// Custom metadata values in R2 (server side: uses Buffer).
// Metadata travels in HTTP headers, which only carry plain ASCII. Anything
// else (São Paulo, an em dash) is sent as an RFC 2047 encoded word,
// "=?UTF-8?B?<base64>?=". R2 stores it decoded and hands it back re-encoded
// word by word, in either form ("=?utf-8?Q?S=C3=A3o?= Paulo"), so reading
// decodes every encoded word in the value.

export const encodeValue = (value: string) =>
  /^[\x20-\x7e]*$/.test(value)
    ? value
    : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;

const ENCODED_WORD = /=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi;

export const decodeValue = (value: string) =>
  value
    // Space between two encoded words isn't part of the text.
    .replace(/(\?=)\s+(?==\?[^?]+\?[BQ]\?)/gi, "$1")
    .replace(ENCODED_WORD, (_word, charset: string, kind: string, text: string) => {
      const bytes =
        kind.toUpperCase() === "B"
          ? Buffer.from(text, "base64")
          : Buffer.from(
              text
                .replace(/_/g, " ")
                .replace(/=([0-9A-F]{2})/gi, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16))),
              "latin1"
            );
      return bytes.toString(/^utf-?8$/i.test(charset) ? "utf8" : "latin1");
    });
