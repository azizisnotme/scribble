//! Direct document writes. No browser navigation, keyboard fallback or edit retries.
use crate::word::Word;
use anyhow::{anyhow, bail, ensure, Result};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Target {
    Word {
        hwnd: isize,
        pid: u32,
        name: String,
    },
    Docs {
        id: String,
        tab: String,
        token: String,
    },
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tab {
    tab_id: String,
    title: String,
    #[serde(default)]
    child_tabs: Vec<Tab>,
}

impl Tab {
    fn contains(&self, id: &str) -> bool {
        self.tab_id == id || self.child_tabs.iter().any(|t| t.contains(id))
    }
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Metadata {
    title: String,
    tabs: Vec<Tab>,
    #[serde(default, skip_serializing)]
    revision_id: String,
}

pub struct Docs {
    client: reqwest::Client,
    url: String,
    token: String,
    tab: String,
    revision: String,
}

fn endpoint(id: &str) -> Result<String> {
    ensure!(
        !id.is_empty()
            && id.len() <= 256
            && id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-')),
        "Invalid Google document ID."
    );
    Ok(format!("https://docs.googleapis.com/v1/documents/{id}"))
}

fn edit(tab: &str, revision: &str, text: &str) -> Value {
    json!({"writeControl":{"requiredRevisionId":revision},
        "requests":[{"insertText":{"endOfSegmentLocation":{"tabId":tab},"text":text}}]})
}

impl Docs {
    fn new(id: &str, token: String, tab: String) -> Result<Self> {
        ensure!(!token.is_empty(), "Connect Google Docs in Live first.");
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .redirect(reqwest::redirect::Policy::none())
            .build()?;
        Ok(Self {
            client,
            url: endpoint(id)?,
            token,
            tab,
            revision: String::new(),
        })
    }

    async fn send(&self, request: reqwest::RequestBuilder) -> Result<Value> {
        let response = request.bearer_auth(&self.token).send().await.map_err(|_| {
            anyhow!("Google Docs did not respond. Check the document before retrying.")
        })?;
        match response.status().as_u16(){
            200=>(),
            400=>bail!("The document changed or Google rejected the edit. Check the tab before resuming."),
            401=>bail!("Google access expired. Reconnect Google Docs in Live."),
            403=>bail!("Check Google Docs consent, edit permission and whether the Docs API is enabled for Scribble."),
            404=>bail!("Cannot access this document. Check the link and Google account."),
            429=>bail!("Google Docs rate limit reached. Wait a minute before resuming."),
            _=>bail!("Google Docs could not confirm the edit. Check the document before resuming."),
        }
        let bytes = response.bytes().await.map_err(|_| {
            anyhow!("Lost the Google response. Check the document before resuming.")
        })?;
        serde_json::from_slice(&bytes)
            .map_err(|_| anyhow!("Unexpected Google response. Check the document before resuming."))
    }

    async fn metadata(&self) -> Result<Metadata> {
        // Only request identifiers, titles and the edit revision. No document body.
        let url=format!("{}?includeTabsContent=true&fields=title,revisionId,tabs(tabId,title,childTabs(tabId,title,childTabs(tabId,title)))",self.url);
        let meta: Metadata = serde_json::from_value(self.send(self.client.get(url)).await?)
            .map_err(|_| anyhow!("Could not read the Google document tabs."))?;
        ensure!(
            !meta.revision_id.is_empty(),
            "This Google document needs edit access."
        );
        Ok(meta)
    }

    async fn append(&mut self, text: &str) -> Result<()> {
        let request = self
            .client
            .post(format!("{}:batchUpdate", self.url))
            .header("Content-Type", "application/json")
            .body(edit(&self.tab, &self.revision, text).to_string());
        let reply = self.send(request).await?;
        self.revision = reply["writeControl"]["requiredRevisionId"]
            .as_str()
            .filter(|r| !r.is_empty())
            .ok_or_else(|| {
                anyhow!("Google did not return a revision. Check the last edit before resuming.")
            })?
            .to_owned();
        Ok(())
    }
}

#[tauri::command]
pub async fn google_document(id: String, token: String) -> Result<Metadata, String> {
    let docs = Docs::new(&id, token, String::new()).map_err(|e| e.to_string())?;
    docs.metadata().await.map_err(|e| e.to_string())
}

pub enum Writer {
    Word(Word),
    Docs(Docs),
}

impl Writer {
    pub async fn open(target: Target) -> Result<Self> {
        match target {
            Target::Word { hwnd, pid, name } => {
                Ok(Self::Word(Word::attach(hwnd, pid, name).await?))
            }
            Target::Docs { id, token, tab } => {
                let mut docs = Docs::new(&id, token, tab)?;
                let meta = docs.metadata().await?;
                ensure!(
                    meta.tabs.iter().any(|t| t.contains(&docs.tab)),
                    "The selected Google Docs tab no longer exists."
                );
                docs.revision = meta.revision_id;
                Ok(Self::Docs(docs))
            }
        }
    }

    pub fn batch_size(&self, wpm: u32) -> usize {
        match self {
            Self::Word(_) => 1,
            // At most one request per 1.2 seconds at the requested pace.
            Self::Docs(_) => wpm.div_ceil(10) as usize,
        }
    }

    pub async fn insert(&mut self, text: &str) -> Result<()> {
        match self {
            Self::Word(word) => word.insert(text).await,
            Self::Docs(docs) => docs.append(text).await,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn documents_keep_revision_order_and_stop_on_conflict() {
        use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let mut docs = Docs::new("example", "fixture".into(), "t.7".into()).unwrap();
        docs.url = format!("http://{}/example", listener.local_addr().unwrap());
        docs.revision = "first".into();
        let server = tokio::spawn(async move {
            for revision in ["first", "second"] {
                let (socket, _) = listener.accept().await.unwrap();
                let mut stream = BufReader::new(socket);
                let mut line = String::new();
                stream.read_line(&mut line).await.unwrap();
                assert!(line.starts_with("POST /example:batchUpdate "));
                let mut size = 0;
                loop {
                    line.clear();
                    stream.read_line(&mut line).await.unwrap();
                    if line.trim().is_empty() {
                        break;
                    }
                    if let Some(n) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                        size = n.trim().parse::<usize>().unwrap();
                    }
                }
                let mut body = vec![0; size];
                stream.read_exact(&mut body).await.unwrap();
                assert_eq!(
                    serde_json::from_slice::<Value>(&body).unwrap(),
                    edit("t.7", revision, "hello")
                );
                let (status, body) = if revision == "first" {
                    (
                        "200 OK",
                        r#"{"writeControl":{"requiredRevisionId":"second"}}"#,
                    )
                } else {
                    ("400 Bad Request", "{}")
                };
                let response = format!(
                    "HTTP/1.1 {status}\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{body}",
                    body.len()
                );
                stream
                    .get_mut()
                    .write_all(response.as_bytes())
                    .await
                    .unwrap();
            }
        });
        docs.append("hello").await.unwrap();
        assert!(docs
            .append("hello")
            .await
            .unwrap_err()
            .to_string()
            .contains("changed"));
        server.await.unwrap();
    }

    #[test]
    fn docs_only_addresses_the_selected_tab_on_the_fixed_host() {
        for id in [
            "",
            "../other",
            "x?fields=*",
            "x:copy",
            "x/other",
            "x#anything",
        ] {
            assert!(endpoint(id).is_err());
        }
        assert_eq!(
            endpoint("a_b-2").unwrap(),
            "https://docs.googleapis.com/v1/documents/a_b-2"
        );
        let payload = edit("t.42", "r2", "hi\n🐾");
        assert_eq!(
            payload["requests"][0]["insertText"]["endOfSegmentLocation"]["tabId"],
            "t.42"
        );
        assert_eq!(payload["requests"][0]["insertText"]["text"], "hi\n🐾");
        assert_eq!(payload["writeControl"]["requiredRevisionId"], "r2");
    }

    #[test]
    fn nested_tabs_are_validated_and_revision_stays_native() {
        let info: Metadata =
            serde_json::from_value(json!({"title":"Doc","revisionId":"abc","tabs":[
                {"title":"Top","tabId":"t.0","childTabs":[{"title":"Child","tabId":"t.1"}]}
            ]}))
            .unwrap();
        assert!(info.tabs[0].contains("t.1"));
        assert!(!info.tabs[0].contains("t.wrong"));
        assert!(serde_json::to_value(info)
            .unwrap()
            .get("revisionId")
            .is_none());
    }
}
