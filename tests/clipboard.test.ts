import assert from "node:assert/strict";
import { test } from "node:test";
import { isSafeUrlScheme, parseUriList, readDataTransfer } from "../dist/clipboard/index.js";

test("[E49] readDataTransfer handles null, deduplicates files, parses uri-list, and truncates long strings", () => {
  assert.deepEqual(readDataTransfer(null), {
    files: [],
    text: "",
    html: "",
    uriList: [],
    custom: Object.create(null),
    truncated: false,
  });

  const fileA = new File(["a"], "a.png", { type: "image/png" });
  const fileB = new File(["b"], "b.png", { type: "image/png" });
  const fakeDt = {
    files: [fileA],
    items: [
      { kind: "file", getAsFile: () => fileA },
      { kind: "file", getAsFile: () => fileB },
    ],
    getData(type: string) {
      if (type === "text/plain") return "hello";
      if (type === "text/html") return "<p onclick='x()'>hi</p>";
      if (type === "text/uri-list") return "# comment\r\nhttps://example.com\r\n\r\n/local\r\n";
      if (type === "application/x-zealakit-quill+json") return '{"ops":[]}';
      return "";
    },
  } as unknown as DataTransfer;

  const payload = readDataTransfer(fakeDt, {
    customTypes: ["application/x-zealakit-quill+json"],
  });
  assert.equal(payload.files.length, 2);
  assert.equal(payload.text, "hello");
  assert.equal(payload.html, "<p onclick='x()'>hi</p>");
  assert.deepEqual(payload.uriList, ["https://example.com", "/local"]);
  assert.deepEqual(
    payload.custom,
    Object.assign(Object.create(null), { "application/x-zealakit-quill+json": '{"ops":[]}' }),
  );
  assert.equal(payload.truncated, false);

  const truncated = readDataTransfer(fakeDt, { maxTextLength: 3 });
  assert.equal(truncated.text, "hel");
  assert.equal(truncated.html, "<p ");
  assert.equal(truncated.truncated, true);

  assert.deepEqual(parseUriList("# c1\nhttps://a.test\n# c2\nhttps://b.test\n"), [
    "https://a.test",
    "https://b.test",
  ]);
});

test("[E50] [NS9] isSafeUrlScheme allows safe schemes and blocks obfuscated javascript/vbscript/data-html", () => {
  assert.equal(isSafeUrlScheme("https://a.com"), true);
  assert.equal(isSafeUrlScheme("http://a.com"), true);
  assert.equal(isSafeUrlScheme("mailto:a@b.com"), true);
  assert.equal(isSafeUrlScheme("tel:+123"), true);
  assert.equal(isSafeUrlScheme("/path/to/page"), true);
  assert.equal(isSafeUrlScheme("./rel"), true);
  assert.equal(isSafeUrlScheme("#sec"), true);

  assert.equal(isSafeUrlScheme("java" + "script:alert(1)"), false);
  assert.equal(isSafeUrlScheme("JaVa" + "ScRiPt:alert(1)"), false);
  assert.equal(isSafeUrlScheme("\u0000javascript:alert(1)"), false);
  assert.equal(isSafeUrlScheme("&#x6a;avascript:alert(1)"), false);
  assert.equal(isSafeUrlScheme("%6aavascript:alert(1)"), false);
  assert.equal(isSafeUrlScheme("vbscript:x"), false);
  assert.equal(isSafeUrlScheme("data:text/html,<script>"), false);

  assert.equal(isSafeUrlScheme("data:image/png;base64,AAA"), false);
  assert.equal(isSafeUrlScheme("data:image/png;base64,AAA", { allowDataImage: true }), true);
  assert.equal(isSafeUrlScheme("data:image/svg+xml,<svg/>", { allowDataImage: true }), false);
});

test("[TEST-UE-04] isSafeUrlScheme rejects protocol-relative URLs under allowRelative true and false", () => {
  assert.equal(isSafeUrlScheme("//attacker.example/x"), false);
  assert.equal(isSafeUrlScheme("//attacker.example/x", { allowRelative: true }), false);
  assert.equal(isSafeUrlScheme("//attacker.example/x", { allowRelative: false }), false);
  assert.equal(isSafeUrlScheme("%2f%2fattacker.example/x", { allowRelative: true }), false);
});
