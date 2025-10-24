// server/utils/smartRAG.js
const STOP = new Set(["el","la","los","las","de","del","un","una","y","o","u","en","por","para","con","sin","que","como","qué","cuál","cual","donde","dónde","a","al"]);
const SYN = { bt:["bluetooth"], precio:["coste","costo"], manual:["guía","documentación"] };

const tok = s => s.toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu,"")
  .replace(/[^\p{L}\p{N}\s]/gu," ").split(/\s+/).filter(Boolean);

export function rewriteQuery(q) {
  const t = tok(q).filter(x=>!STOP.has(x));
  const out = new Set([t.join(" ")]);
  t.forEach(x => SYN[x]?.forEach(s => out.add(t.map(y=>y===x?s:y).join(" "))));
  if (t.length>=2){ out.add(t.map(x=>`"${x}"`).join(" AND ")); out.add(t.join(" OR ")); }
  return [...out].slice(0,6);
}

export function rrf(buckets, K=60){
  const m = new Map();
  for (const b of buckets){
    for (const it of b.items){
      const id = it.id;
      const r = it.rank ?? 9999;
      const sc = 1/(K+r);
      const prev = m.get(id) || {passage:it, score:0};
      prev.score += sc;
      m.set(id, prev);
    }
  }
  return [...m.values()].sort((a,b)=>b.score-a.score).map(x=>({...x.passage, score:x.score}));
}

const kwset = s => new Set(tok(s).filter(x=>!STOP.has(x)&&x.length>1));
const jaccard = (A,B)=>{ const a=[...A], inter=a.filter(x=>B.has(x)).length; const uni=new Set([...A,...B]).size; return uni? inter/uni:0; };

function proximityBoost(qset, text){
  const t = tok(text).filter(x=>!STOP.has(x));
  const idx = t.map((w,i)=>qset.has(w)?i:-1).filter(i=>i>=0).sort((a,b)=>a-b);
  if (idx.length<2) return 0;
  let best=0; for(let i=0;i<idx.length-1;i++){ const span=idx[i+1]-idx[i]; best=Math.max(best, 1 - span/20); }
  return Math.max(0,best);
}

export function heuristicRerank(q, list, topN=30){
  const qset = kwset(q);
  return list.slice(0,topN).map(p=>{
    const k = kwset(`${p.title??""} ${p.heading??""} ${p.text}`);
    const overlap = jaccard(qset,k);
    const titleB = p.title? jaccard(qset,kwset(p.title))*0.6:0;
    const headB  = p.heading? jaccard(qset,kwset(p.heading))*0.4:0;
    const prox   = proximityBoost(qset,p.text)*0.3;
    const src    = typeof p.score==="number" ? Math.tanh(p.score/10)*0.2 : 0;
    return {...p, score: overlap + titleB + headB + prox + src};
  }).sort((a,b)=> (b.score??0)-(a.score??0));
}

export function mmr(query, cand, lambda=0.75, limit=8){
  const picked=[]; const qset=kwset(query);
  const sim=(a,b)=>jaccard(kwset(a.text),kwset(b.text));
  const rel=a=>jaccard(qset,kwset(a.text));
  const pool=[...cand];
  while(picked.length<limit && pool.length){
    let bi=0, bs=-Infinity;
    for(let i=0;i<pool.length;i++){
      const c=pool[i];
      const red = picked.length? Math.max(...picked.map(p=>sim(c,p))) : 0;
      const s = lambda*rel(c) - (1-lambda)*red;
      if (s>bs){ bs=s; bi=i; }
    }
    picked.push(pool.splice(bi,1)[0]);
  }
  return picked;
}

export function buildPrompt(query, ctx){
  const cit = ctx.map((p,i)=>`[${i+1}] ${p.title ?? p.docId ?? p.id}`).join("\n");
  const snips = ctx.map((p,i)=>`[${i+1}] ${p.text}`).join("\n---\n");
  return `Responde a la consulta de forma breve y precisa. Usa solo el contexto.
Si falta info, dilo. Termina con "Fuentes" citando los IDs.

Consulta:
${query}

Contexto:
${snips}

Fuentes disponibles:
${cit}`;
}
