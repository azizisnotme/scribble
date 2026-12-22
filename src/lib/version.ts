export function versionIsOlder(current: string, minimum: string) {
  const required = minimum.trim()
  if (!required) return false
  const parts = (value: string) => value.split('.').map((part) => Number.parseInt(part, 10) || 0)
  const left = parts(current)
  const right = parts(required)
  for (let index = 0; index < 3; index += 1) {
    const have = left[index] ?? 0
    const need = right[index] ?? 0
    if (have < need) return true
    if (have > need) return false
  }
  return false
}
