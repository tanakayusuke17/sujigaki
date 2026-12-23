// 行単位の差分（unified 形式・前後 2 行）。gen test --dry-run で、既存のテスト雛形と新しい雛形の違いを見せる（§5.3 / §6.1）
export function unifiedDiff(a: string, b: string, aName: string, bName: string, context = 2): string {
  const x = a.split("\n"), y = b.split("\n");
  // LCS（雛形は小さいので O(n·m) でよい）
  const n = x.length, m = y.length;
  const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i]![j] = x[i] === y[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
  const ops: { t: " " | "-" | "+"; s: string; i: number; j: number }[] = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) { ops.push({ t: " ", s: x[i]!, i, j }); i++; j++; }
    else if (j < m && (i === n || L[i]![j + 1]! >= L[i + 1]![j]!)) { ops.push({ t: "+", s: y[j]!, i, j }); j++; }
    else { ops.push({ t: "-", s: x[i]!, i, j }); i++; }
  }
  // 変更の前後 context 行をまとめて hunk にする
  const out = [`--- ${aName}`, `+++ ${bName}`];
  let k = 0;
  while (k < ops.length) {
    if (ops[k]!.t === " ") { k++; continue; }
    let start = Math.max(0, k - context), end = k;
    for (;;) {
      while (end < ops.length && ops[end]!.t !== " ") end++;
      let next = end;
      while (next < ops.length && ops[next]!.t === " " && next - end < context * 2) next++;
      if (next < ops.length && ops[next]!.t !== " ") { end = next; continue; }
      end = Math.min(ops.length, end + context);
      break;
    }
    const h = ops.slice(start, end);
    const aLen = h.filter((o) => o.t !== "+").length, bLen = h.filter((o) => o.t !== "-").length;
    out.push(`@@ -${h[0]!.i + 1},${aLen} +${h[0]!.j + 1},${bLen} @@`, ...h.map((o) => o.t + o.s));
    k = end;
  }
  return out.join("\n");
}
