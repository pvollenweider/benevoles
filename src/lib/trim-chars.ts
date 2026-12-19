// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Removes a set of characters from the ends of a string, in linear time.
 *
 * Replaces patterns such as `/\/+$/` or `/^-+|-+$/g`: a regular expression anchored at the end
 * retries from every position of a long run (`"////…x"`), which costs quadratic time on a
 * string built for it. `chars` lists single UTF-16 characters (`"/"`, `"-"`, `".!?…"`).
 * Pure: no Prisma, no env, safe in client components.
 */
export function trimEndChars(text: string, chars: string): string {
  let end = text.length
  while (end > 0 && chars.includes(text[end - 1])) end--
  return text.slice(0, end)
}

export function trimStartChars(text: string, chars: string): string {
  let start = 0
  while (start < text.length && chars.includes(text[start])) start++
  return text.slice(start)
}

export function trimChars(text: string, chars: string): string {
  return trimStartChars(trimEndChars(text, chars), chars)
}
