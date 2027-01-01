---
"protoc-gen-pvschema-ts": minor
---

Match protovalidate for `string.email` and, in Valibot, for `string.min_len`, `max_len`, and `len`. The Valibot output now uses `rfcEmail`, `minCodePoints`, `maxCodePoints`, and `codePoints`, and needs Valibot 1.5 or later. If you set a message for `v.email`, set it for `v.rfcEmail`. If you set one for `v.minLength`, `v.maxLength`, or `v.length` on strings, set it for the code point actions too.
