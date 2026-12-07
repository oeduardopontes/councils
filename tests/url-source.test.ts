import { describe, expect, it } from "vitest";
import { fetchSourceFromUrl, htmlToText } from "@/lib/url-source";

describe("htmlToText", () => {
  it("strips chrome, keeps paragraphs, and decodes entities", () => {
    const html = `<html><head><title>T</title><style>.x{}</style></head>
      <body><nav>Menu</nav><article><h1>On craft</h1><p>First &amp; second.</p><p>Third&nbsp;line.</p><script>alert(1)</script></article><footer>Footer</footer></body></html>`;
    const text = htmlToText(html);
    expect(text).toContain("On craft");
    expect(text).toContain("First & second.");
    expect(text).toContain("Third line.");
    expect(text).not.toContain("Menu");
    expect(text).not.toContain("Footer");
    expect(text).not.toContain("alert(1)");
  });
});

describe("fetchSourceFromUrl", () => {
  it("refuses local and private addresses", async () => {
    await expect(fetchSourceFromUrl("http://127.0.0.1:3000/")).rejects.toThrow(/Local and private/);
    await expect(fetchSourceFromUrl("http://localhost/")).rejects.toThrow(/Local and private/);
    await expect(fetchSourceFromUrl("http://192.168.1.10/")).rejects.toThrow(/Local and private/);
    await expect(fetchSourceFromUrl("http://10.0.0.1/")).rejects.toThrow(/Local and private/);
  });

  it("refuses non-http schemes and malformed URLs", async () => {
    await expect(fetchSourceFromUrl("file:///etc/passwd")).rejects.toThrow(/http/);
    await expect(fetchSourceFromUrl("not a url at all")).rejects.toThrow();
  });
});
