/* Plainproof files: import .txt/.md/.docx and export .txt/.md/.docx with a tiny zip reader/writer. */
(function (FR) {
  "use strict";
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  var enc = new TextEncoder(), dec = new TextDecoder();

  async function unzipEntry(buf, name) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), eocd = -1;
    for (var i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("This file isn't a valid .docx.");
    var count = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true);
    for (var e = 0; e < count; e++) {
      var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true),
          xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      var nm = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      if (nm === name) {
        var lnlen = dv.getUint16(off + 26, true), lxlen = dv.getUint16(off + 28, true), start = off + 30 + lnlen + lxlen;
        var data = u8.subarray(start, start + csize);
        if (method === 0) return dec.decode(data);
        if (method !== 8) throw new Error("Unsupported compression in .docx.");
        var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return await new Response(stream).text();
      }
      p += 46 + nlen + xlen + clen;
    }
    throw new Error("No document text found in this .docx.");
  }

  function docxText(xml) {
    var doc = new DOMParser().parseFromString(xml, "application/xml"), W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    var paras = doc.getElementsByTagNameNS(W, "p"), out = [];
    for (var i = 0; i < paras.length; i++) {
      var s = "", walker = paras[i].getElementsByTagNameNS(W, "*");
      for (var j = 0; j < walker.length; j++) {
        var n = walker[j];
        if (n.localName === "t") s += n.textContent; else if (n.localName === "tab") s += "\t"; else if (n.localName === "br") s += "\n";
      }
      out.push(s);
    }
    return out.join("\n").replace(/\n{3,}/g, "\n\n");
  }

  function zip(files) {
    var parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = typeof f.data === "string" ? enc.encode(f.data) : f.data, crc = crc32(data);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(8, 0, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var csize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  }
  function xmlEsc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function makeDocx(title, body) {
    var paras = (title ? ['<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="40"/></w:rPr><w:t xml:space="preserve">' + xmlEsc(title) + "</w:t></w:r></w:p>"] : [])
      .concat(body.split("\n").map(function (l) { return '<w:p><w:r><w:t xml:space="preserve">' + xmlEsc(l) + "</w:t></w:r></w:p>"; }));
    return zip([
      { name: "[Content_Types].xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
      { name: "_rels/.rels", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { name: "word/document.xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + paras.join("") + "</w:body></w:document>" }
    ]);
  }
  function save(blob, filename) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function safeName(t) { return (t || "Untitled").replace(/[\\/:*?"<>|]+/g, "").slice(0, 80).trim() || "Untitled"; }

  FR.files = {
    read: async function (file) {
      var name = file.name.replace(/\.[^.]+$/, "");
      if (/\.docx$/i.test(file.name)) return { title: name, body: docxText(await unzipEntry(await file.arrayBuffer(), "word/document.xml")) };
      if (/\.(txt|md|markdown|text|rtf|csv|html?)$/i.test(file.name) || /^text\//.test(file.type)) {
        var t = await file.text();
        if (/\.html?$/i.test(file.name)) t = new DOMParser().parseFromString(t, "text/html").body.innerText;
        return { title: name, body: t.replace(/\r\n/g, "\n") };
      }
      throw new Error("Use a .docx, .txt or .md file.");
    },
    export: function (doc, kind) {
      var n = safeName(doc.title);
      if (kind === "docx") return save(makeDocx(doc.title, doc.body), n + ".docx");
      if (kind === "md") return save(new Blob([(doc.title ? "# " + doc.title + "\n\n" : "") + doc.body], { type: "text/markdown" }), n + ".md");
      return save(new Blob([(doc.title ? doc.title + "\n\n" : "") + doc.body], { type: "text/plain" }), n + ".txt");
    },
    save: save, safeName: safeName, makeDocx: makeDocx, docxText: docxText, unzipEntry: unzipEntry
  };
})(window.FR = window.FR || {});
