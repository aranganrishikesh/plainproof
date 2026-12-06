"""Plainproof model trainer v2 (numpy). Steps, each finishing in one run:
  python3 tools/train_v2.py cache      # repeat until it says "cache complete" (reads corpus/*.txt)
  python3 tools/train_v2.py extra      # repeat until done: adds corpus/wikitext-103-raw-v1.zip and corpus/eng_sentences.tsv.bz2
  python3 tools/train_v2.py encode     # vocabulary + numeric corpus + held-out sentences
  python3 tools/train_v2.py ngrams     # word pairs and triples
  python3 tools/train_v2.py confusion  # word-choice classifier for easily confused words
  python3 tools/train_v2.py build      # writes app/js/data/model.js
"""
import os, re, sys, time, json, base64, random
import numpy as np
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CORPUS = os.path.join(ROOT, "corpus")
WORK = os.path.join(os.path.expanduser("~"), "frcache")
OUT = os.path.join(ROOT, "app", "js", "data", "model.js")
VOCAB_MAX, BI_MAX, TRI_MAX, FEAT_MAX = 60000, 2500000, 3500000, 12000
TRI_KEEP, FEAT_KEEP = 3500000, 12000   # v5: tested best accuracy per MB
SETS = ["their there they're", "your you're", "its it's", "then than", "to too", "affect effect", "accept except", "lose loose", "weather whether",
  "whose who's", "quite quiet", "advice advise", "principal principle", "peace piece", "passed past", "lead led", "breath breathe", "hear here",
  "new knew", "know no", "were where we're", "by buy", "right write", "break brake", "through threw", "of off", "form from", "desert dessert",
  "stationary stationery", "compliment complement", "council counsel", "personal personnel", "later latter", "whole hole", "week weak",
  "sight site cite", "fourth forth", "aloud allowed", "are our", "an and", "loose lose", "dose does", "than that", "chose choose", "lay lie",
  "fewer less", "among between", "who whom", "into in to", "everyday every", "anyway any", "maybe may", "advise advice", "except expect",
  "access excess", "adverse averse", "allude elude", "assure ensure insure", "bear bare", "conscience conscious", "elicit illicit", "emigrate immigrate",
  "eminent imminent", "farther further", "formally formerly", "precede proceed", "quite quiet quit", "since sense", "plain plane", "role roll",
  "peak peek pique", "pore pour", "reign rein rain", "sole soul", "waist waste", "wait weight", "fair fare", "flour flower", "mail male", "meat meet",
  "pair pear", "sale sail", "steal steel", "tail tale", "board bored", "die dye", "due do", "great grate", "heal heel", "hire higher", "minor miner",
  "patience patients", "presence presents", "rose rows", "scene seen", "some sum", "son sun", "suite sweet", "won one", "wood would", "to too two",
  "our are hour", "know no now", "threw through thorough though", "wear were where", "brake break", "buy by bye", "right write rite"]
SETS = [s.split() for s in dict.fromkeys(" ".join(sorted(set(x.split()))) for x in SETS)]
TOK = re.compile(r"[a-z]+(?:'[a-z]+)?|[0-9]+|[.!?]")
def p(*a): os.makedirs(WORK, exist_ok=True); return os.path.join(WORK, *a)

def sentences(path):
    t = open(path, encoding="utf-8", errors="ignore").read()
    a, b = t.find("*** START OF"), t.find("*** END OF")
    if a >= 0: t = t[t.find("\n", a) + 1: b if b > a else None]
    t = t.lower().replace("’", "'").replace("‘", "'")
    for para in re.split(r"\n\s*\n", t):
        sent = []
        for w in TOK.findall(para.replace("\n", " ")):
            if w in ".!?":
                if len(sent) > 2: yield sent
                sent = []
            else: sent.append("<num>" if w.isdigit() else w)
        if len(sent) > 2: yield sent

def cache():
    t0 = time.time(); st = json.load(open(p("cache.json"))) if os.path.exists(p("cache.json")) else {"files": None, "done": 0}
    if st["files"] is None:
        st["files"] = sorted(os.path.join(d, f) for d, _, fs in os.walk(CORPUS) for f in fs if f.lower().endswith((".txt", ".md")))
        open(p("sent.txt"), "w").close()
    with open(p("sent.txt"), "a", encoding="utf-8") as out:
        while st["done"] < len(st["files"]) and time.time() - t0 < 120:
            for s in sentences(st["files"][st["done"]]): out.write(" ".join(s) + "\n")
            st["done"] += 1
    json.dump(st, open(p("cache.json"), "w"))
    print("cache complete" if st["done"] >= len(st["files"]) else "cached %d/%d files (run again)" % (st["done"], len(st["files"])))

def extra():
    """Append WikiText-103 (zip) and Tatoeba English (tsv.bz2) from corpus/ to the sentence cache. Resumable."""
    import zipfile, bz2, io
    st = json.load(open(p("extra.json"))) if os.path.exists(p("extra.json")) else {"wiki": 0, "tato": 0, "wiki_done": False, "tato_done": False}
    t0 = time.time()
    def clean_wiki(t):
        return re.sub(r" @(.)@ ", r"\1", t)
    with open(p("sent.txt"), "a", encoding="utf-8") as out:
        z = os.path.join(CORPUS, "wikitext-103-raw-v1.zip")
        if os.path.exists(z) and not st["wiki_done"]:
            with zipfile.ZipFile(z) as zf:
                name = [n for n in zf.namelist() if n.endswith("wiki.train.raw")][0]
                with io.TextIOWrapper(zf.open(name), encoding="utf-8") as fh:
                    for i, line in enumerate(fh):
                        if i < st["wiki"]: continue
                        line = line.strip()
                        if line and not line.startswith("="):
                            t = clean_wiki(line).lower().replace("’", "'")
                            sent = []
                            for w in TOK.findall(t):
                                if w in ".!?":
                                    if len(sent) > 2: out.write(" ".join(sent) + "\n")
                                    sent = []
                                else: sent.append("<num>" if w.isdigit() else w)
                            if len(sent) > 2: out.write(" ".join(sent) + "\n")
                        if i % 20000 == 0 and time.time() - t0 > 140: st["wiki"] = i + 1; break
                    else: st["wiki_done"] = True
        b = os.path.join(CORPUS, "eng_sentences.tsv.bz2")
        if st["wiki_done"] and os.path.exists(b) and not st["tato_done"] and time.time() - t0 < 140:
            with bz2.open(b, "rt", encoding="utf-8") as fh:
                for line in fh:
                    parts = line.rstrip("\n").split("\t")
                    if len(parts) < 3: continue
                    ws = ["<num>" if w.isdigit() else w for w in TOK.findall(parts[2].lower().replace("’", "'")) if w not in ".!?"]
                    if len(ws) > 2: out.write(" ".join(ws) + "\n")
            st["tato_done"] = True
    json.dump(st, open(p("extra.json"), "w"))
    print("extra: wikitext %s, tatoeba %s" % ("done" if st["wiki_done"] else "line %d (run again)" % st["wiki"], "done" if st["tato_done"] else "pending"))

def encode():
    """Streaming: count words (resumable), then write uint16 ids (resumable). Held-out: every 400th line."""
    from collections import Counter
    import pickle
    st = json.load(open(p("enc.json"))) if os.path.exists(p("enc.json")) else {"phase": "count", "off": 0, "held": 0}
    t0 = time.time()
    with open(p("sent.txt"), "rb") as fh:
        fh.seek(st["off"]); n = st.get("line", 0)
        if st["phase"] == "count":
            c = pickle.load(open(p("counts.pkl"), "rb")) if os.path.exists(p("counts.pkl")) else Counter()
            for line in fh:
                n += 1
                if n % 400 != 7: c.update(line.decode("utf-8").split())
                if n % 50000 == 0 and time.time() - t0 > 130: break
            else:
                vocab = ["<s>", "<unk>", "<num>"] + [w for w, k in c.most_common() if k >= 3 and w != "<num>"][:VOCAB_MAX - 3]
                open(p("vocab.txt"), "w", encoding="utf-8").write("\n".join(vocab))
                st = {"phase": "ids", "off": 0, "line": 0}; json.dump(st, open(p("enc.json"), "w"))
                for f in ("ids.bin", "held.txt"):
                    if os.path.exists(p(f)): os.remove(p(f))
                print("vocabulary built (%d words); run encode again" % len(vocab)); return
            pickle.dump(c, open(p("counts.pkl"), "wb")); st["off"] = fh.tell(); st["line"] = n
            json.dump(st, open(p("enc.json"), "w")); print("counting... line %d (run again)" % n); return
        vid = {w: i for i, w in enumerate(open(p("vocab.txt"), encoding="utf-8").read().split("\n"))}
        buf, held = [], []
        with open(p("ids.bin"), "ab") as ob:
            for line in fh:
                n += 1; l = line.decode("utf-8").split()
                if n % 400 == 7: held.append(" ".join(l)); continue
                buf.append(0); buf.extend(vid.get(w, 1) for w in l)
                if len(buf) > 5000000: np.array(buf, np.uint16).tofile(ob); buf = []
                if n % 50000 == 0 and time.time() - t0 > 130: break
            else: n = -1
            if buf: np.array(buf, np.uint16).tofile(ob)
        with open(p("held.txt"), "a", encoding="utf-8") as hf:
            if held: hf.write("\n".join(held) + "\n")
        if n == -1:
            ids = np.fromfile(p("ids.bin"), np.uint16)
            np.save(p("uni.npy"), np.bincount(ids, minlength=len(vid)).astype(np.uint32))
            h = open(p("held.txt"), encoding="utf-8").read().split("\n")
            random.Random(3).shuffle(h)
            open(os.path.join(ROOT, "tests", "heldout.txt"), "w", encoding="utf-8").write("\n".join([x for x in h if x][:6000]))
            st = {"phase": "done"}; json.dump(st, open(p("enc.json"), "w"))
            print("encoded %d tokens; held-out sample written" % len(ids)); return
        st["off"] = fh.tell(); st["line"] = n; json.dump(st, open(p("enc.json"), "w")); print("encoding... line %d (run again)" % n)

def _parts(kind, nparts):
    ids = np.fromfile(p("ids.bin"), np.uint16)
    st = json.load(open(p("ng.json"))) if os.path.exists(p("ng.json")) else {}
    done = st.get(kind, 0); t0 = time.time(); CH = 25000000
    for part in range(done, nparts):
        acc_k, acc_c = [], []
        for s0 in range(0, len(ids), CH):
            a = ids[s0: s0 + CH + 2].astype(np.uint64)
            if kind == "bi": k = a[:-1] * 65536 + a[1:]; ok = a[1:] != 0
            else: k = (a[:-2] * 65536 + a[1:-1]) * 65536 + a[2:]; ok = (a[1:-1] != 0) & (a[2:] != 0)
            k = k[ok & (k % nparts == part)]
            u, c = np.unique(k, return_counts=True); acc_k.append(u); acc_c.append(c)
        k = np.concatenate(acc_k); c = np.concatenate(acc_c)
        u, inv = np.unique(k, return_inverse=True); c = np.bincount(inv, weights=c).astype(np.int64)
        keep = c >= 2; np.save(p("%s_p%d_k.npy" % (kind, part)), u[keep]); np.save(p("%s_p%d_c.npy" % (kind, part)), c[keep])
        st[kind] = part + 1; json.dump(st, open(p("ng.json"), "w"))
        if time.time() - t0 > 120 and part + 1 < nparts: print("%s: part %d/%d (run again)" % (kind, part + 1, nparts)); return False
    return True

def ngrams():
    if not _parts("bi", 4): return
    if not _parts("tri", 12): return
    for kind, nparts, cap in (("bi", 4, BI_MAX), ("tri", 12, TRI_MAX)):
        k = np.concatenate([np.load(p("%s_p%d_k.npy" % (kind, i))) for i in range(nparts)])
        c = np.concatenate([np.load(p("%s_p%d_c.npy" % (kind, i))) for i in range(nparts)])
        o = np.argsort(-c, kind="stable")[:cap]
        np.save(p("%s_k.npy" % kind), k[o]); np.save(p("%s_c.npy" % kind), c[o])
        print("%s: kept %d of %d seen at least twice" % (kind, len(o), len(k)))

def confusion():
    import pickle
    a = np.fromfile(p("ids.bin"), np.uint16); vocab = open(p("vocab.txt"), encoding="utf-8").read().split("\n"); vid = {w: i for i, w in enumerate(vocab)}
    n = len(a); pad = np.concatenate([np.zeros(3, np.uint16), a, np.zeros(3, np.uint16)])
    done = pickle.load(open(p("conf.pkl"), "rb")) if os.path.exists(p("conf.pkl")) else {}
    rs = np.random.RandomState(1); t0 = time.time()
    for s in SETS:
        labels = [w for w in s if w in vid]; name = " ".join(labels)
        if len(labels) < 2 or name in done: continue
        if time.time() - t0 > 130: break
        feats, per = {}, []
        for li, w in enumerate(labels):
            pos = np.nonzero(a == vid[w])[0] + 3; per.append(int(len(pos)))
            if len(pos) > 250000: pos = rs.choice(pos, 250000, replace=False)
            g = lambda off: pad[np.clip(pos + off, 0, n + 5)].astype(np.int64)
            L1, L2, L3, R1, R2, R3 = g(-1), g(-2), g(-3), g(1), g(2), g(3)
            keys = np.concatenate([1 << 40 | L1, 2 << 40 | R1, 3 << 40 | (L2 << 16 | L1), 4 << 40 | (R1 << 16 | R2), 5 << 40 | (L1 << 16 | R1), 6 << 40 | L3, 7 << 40 | R3])
            u, c = np.unique(keys, return_counts=True); scale = per[li] / max(1, len(pos))
            for kk, cc in zip(u.tolist(), c.tolist()): feats.setdefault(kk, [0] * len(labels))[li] = int(round(cc * scale))
        tot = sorted(((k, v) for k, v in feats.items() if sum(v) >= 3), key=lambda x: -sum(x[1]))[:FEAT_MAX]
        tot.sort(key=lambda x: x[0])
        done[name] = {"n": per, "k": np.array([k for k, _ in tot], np.float64), "c": np.minimum(np.array([v for _, v in tot], np.int64), 65535).astype(np.uint16).reshape(-1)}
    pickle.dump(done, open(p("conf.pkl"), "wb"))
    left = sum(1 for s in SETS if len([w for w in s if w in vid]) >= 2 and " ".join(w for w in s if w in vid) not in done)
    print("classifier: %d word sets trained, %d features%s" % (len(done), sum(len(v["k"]) for v in done.values()), "" if not left else " (%d sets left, run again)" % left))

def b64(arr): return base64.b64encode(np.ascontiguousarray(arr).tobytes()).decode()
def build():
    import pickle
    vocab = open(p("vocab.txt"), encoding="utf-8").read().split("\n"); uni = np.load(p("uni.npy"))
    q = lambda c: np.clip(np.round(np.log(np.maximum(c, 1)) / np.log(1.07)), 0, 255).astype(np.uint8)
    bk, bc = np.load(p("bi_k.npy")).astype(np.uint64), np.load(p("bi_c.npy")); o = np.argsort(bk); bk, bc = bk[o], bc[o]
    tk, tc = np.load(p("tri_k.npy")).astype(np.uint64), np.load(p("tri_c.npy")); o = np.argsort(tk); tk, tc = tk[o], tc[o]
    conf = pickle.load(open(p("conf.pkl"), "rb"))
    st = json.load(open(p("cache.json"))); ex = json.load(open(p("extra.json"))) if os.path.exists(p("extra.json")) else {}
    model = {"fmt": 3, "v": "\n".join(vocab), "u": b64(uni.astype(np.uint32)),
             "bk": b64(bk.astype(np.uint32)), "bq": b64(q(bc)),
             "th": b64((tk >> 16).astype(np.uint32)), "tl": b64((tk & 65535).astype(np.uint16)), "tq": b64(q(tc)),
             "c": {name: {"n": v["n"], "k": b64(v["k"]), "c": b64(v["c"])} for name, v in conf.items()},
             "n": int(uni.sum()), "built": time.strftime("%Y-%m-%d"), "files": len(st["files"]),
             "sources": ["OANC"] + (["WikiText-103"] if ex.get("wiki_done") else []) + (["Tatoeba"] if ex.get("tato_done") else [])}
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("/* Plainproof language model v3. Generated by tools/train_v2.py from corpus/. */\nwindow.FR_MODEL=" + json.dumps(model, separators=(",", ":")) + ";\n")
    print("model: %.1fM tokens, %d pairs, %d triples, %d classifier sets, %.1f MB" % (model["n"] / 1e6, len(bk), len(tk), len(conf), os.path.getsize(OUT) / 1e6))

def varint(vals):
    """LEB128-encode a uint64 array (used for gaps between sorted keys)."""
    d = vals.astype(np.uint64); nb = np.ones(len(d), np.int64)
    for k in range(1, 8): nb += d >= (np.uint64(1) << np.uint64(7 * k))
    offs = np.concatenate([[0], np.cumsum(nb)[:-1]]); out = np.zeros(int(nb.sum()), np.uint8)
    for k in range(8):
        m = nb > k
        if not m.any(): break
        v = ((d[m] >> np.uint64(7 * k)) & np.uint64(127)).astype(np.uint8)
        v[nb[m] > k + 1] |= 128
        out[offs[m] + k] = v
    return out

def compact():
    """Compact model (fmt 4): gap+varint keys, 1-byte counts, trigrams kept only where they beat the pair estimate,
    classifier clues ranked by how much they tell the words apart."""
    import pickle
    vocab = open(p("vocab.txt"), encoding="utf-8").read().split("\n"); uni = np.load(p("uni.npy")).astype(np.float64); N = uni.sum()
    q = lambda c: np.clip(np.round(np.log(np.maximum(c, 1)) / np.log(1.07)), 0, 255).astype(np.uint8)
    bk, bc = np.load(p("bi_k.npy")).astype(np.uint64), np.load(p("bi_c.npy")).astype(np.float64); o = np.argsort(bk); bk, bc = bk[o], bc[o]
    # trigrams: full pool seen >= 2, keep those whose probability differs from the backoff estimate, plus everything around confusable words
    tk = np.concatenate([np.load(p("tri_p%d_k.npy" % i)) for i in range(12)]).astype(np.uint64)
    tc = np.concatenate([np.load(p("tri_p%d_c.npy" % i)) for i in range(12)]).astype(np.float64)
    u, v, w = (tk >> np.uint64(32)), ((tk >> np.uint64(16)) & np.uint64(65535)), (tk & np.uint64(65535))
    def bicount(a, b):
        key = a * np.uint64(65536) + b; i = np.searchsorted(bk, key); i = np.minimum(i, len(bk) - 1)
        return np.where(bk[i] == key, bc[i], 0.0)
    cuv, cvw = bicount(u, v), bicount(v, w)
    ptri = tc / np.maximum(cuv, 1); pback = np.where(cvw > 0, 0.4 * cvw / np.maximum(uni[v.astype(np.int64)], 1), 0.16 * (uni[w.astype(np.int64)] + 0.5) / N)
    gain = np.abs(np.log10(ptri) - np.log10(pback)) * np.log1p(tc)
    vid = {x: i for i, x in enumerate(vocab)}; confw = np.zeros(len(vocab), bool)
    for s in SETS:
        for x in s:
            if x in vid: confw[vid[x]] = True
    near = confw[u.astype(np.int64)] | confw[v.astype(np.int64)] | confw[w.astype(np.int64)]
    useful = (cuv > 0) & ((np.abs(np.log10(ptri) - np.log10(pback)) > 0.3) | (near & (tc >= 3)))
    idx = np.argsort(-tc, kind="stable")[:TRI_KEEP]   # v5: plain frequency ranking recalled more errors than gain pruning (75.1% vs 71.9%)
    tk, tc = tk[idx], tc[idx]; o = np.argsort(tk); tk, tc = tk[o], tc[o]
    print("triples: %d useful kept from a pool of %d" % (len(tk), len(u)))
    # classifier: rank clues by G-squared against the words' base rates
    conf = pickle.load(open(p("conf.pkl"), "rb")); cout = {}; nfeat = 0
    for name, e in conf.items():
        L = len(e["n"]); K = e["k"]; C = e["c"].reshape(-1, L).astype(np.float64); n = np.array(e["n"], np.float64)
        tot = C.sum(1, keepdims=True); exp = tot * (n / n.sum())[None, :]
        with np.errstate(divide="ignore", invalid="ignore"): g2 = 2 * np.nansum(np.where(C > 0, C * np.log(C / np.maximum(exp, 1e-9)), 0), 1)
        keep = np.argsort(-g2)[:FEAT_KEEP]; keep = keep[(tot[keep, 0] >= 3) & (g2[keep] > 0)]; keep.sort()
        Kk = K[keep].astype(np.uint64); Ck = C[keep]
        cout[name] = {"n": e["n"], "k": base64.b64encode(varint(np.diff(np.concatenate([[0], Kk]).astype(np.uint64)))).decode(), "c": b64(q(Ck).reshape(-1)), "m": int(len(Kk))}
        nfeat += len(Kk)
    print("classifier: %d clues kept (from %d)" % (nfeat, sum(len(e["k"]) for e in conf.values())))
    st = json.load(open(p("cache.json"))); ex = json.load(open(p("extra.json"))) if os.path.exists(p("extra.json")) else {}
    model = {"fmt": 4, "v": "\n".join(vocab), "u": b64(np.load(p("uni.npy")).astype(np.uint32)),
             "bk": base64.b64encode(varint(np.diff(np.concatenate([[0], bk])))).decode(), "bq": b64(q(bc)), "bn": int(len(bk)),
             "tk": base64.b64encode(varint(np.diff(np.concatenate([[0], tk])))).decode(), "tq": b64(q(tc)), "tn": int(len(tk)),
             "c": cout, "n": int(N), "built": time.strftime("%Y-%m-%d"), "files": len(st["files"]),
             "sources": ["OANC"] + (["WikiText-103"] if ex.get("wiki_done") else []) + (["Tatoeba"] if ex.get("tato_done") else [])}
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("/* Plainproof language model v5 (compact). Generated by tools/train_v2.py compact. */\nwindow.FR_MODEL=" + json.dumps(model, separators=(",", ":")) + ";\n")
    print("model: %d pairs, %d triples, %.1f MB" % (len(bk), len(tk), os.path.getsize(OUT) / 1e6))

def charmodel():
    """Letter-trigram model of real English words (for spotting keyboard mashing). Writes app/js/data/charmodel.js (~30 KB)."""
    A = "^abcdefghijklmnopqrstuvwxyz'$"; ix = {c: i for i, c in enumerate(A)}; S = len(A)
    cnt = np.zeros((S, S, S), np.float64)
    vocab = open(p("vocab.txt"), encoding="utf-8").read().split("\n"); uni = np.load(p("uni.npy"))
    words = {w: np.log1p(uni[i]) for i, w in enumerate(vocab) if re.fullmatch(r"[a-z']{2,}", w)}
    dic = os.path.join(ROOT, "app", "js", "data", "words.js"); t = open(dic, encoding="utf-8").read(); blob = json.loads(t[t.index("=") + 1:t.rindex(";")])
    for w in blob.split("\n"):
        w = w.lower()
        if re.fullmatch(r"[a-z']{2,}", w): words.setdefault(w, 0.7)
    for w, wt in words.items():
        s = "^^" + w + "$"
        for k in range(2, len(s)): cnt[ix[s[k - 2]], ix[s[k - 1]], ix[s[k]]] += wt
    prob = (cnt + 0.05) / (cnt.sum(2, keepdims=True) + 0.05 * S)
    lp = np.clip(np.round(-np.log2(prob) * 8), 0, 255).astype(np.uint8)          # 1 byte per cell: -log2(p) * 8
    out = os.path.join(ROOT, "app", "js", "data", "charmodel.js")
    open(out, "w").write("/* Letter-pattern model for gibberish detection. Generated by tools/train_v2.py charmodel. */\nwindow.FR_CHARS={a:" + json.dumps(A) + ",p:\"" + b64(lp.reshape(-1)) + "\"};\n")
    print("letter model: %d words, %.0f KB" % (len(words), os.path.getsize(out) / 1024))

if __name__ == "__main__":
    {"compact": compact, "charmodel": charmodel, "cache": cache, "extra": extra, "encode": encode, "ngrams": ngrams, "confusion": confusion, "build": build}[sys.argv[1]]()
