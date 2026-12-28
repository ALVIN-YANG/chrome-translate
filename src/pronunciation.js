// 只读取扩展自带的原始词表，不在普通网页里加载整份数据。
const wordlists = new Map();
async function loadWordlist(region) {
  const path = `en_${region}.txt.gz`;
  const response = await fetch(globalThis.chrome?.runtime?.getURL?.(path) || path);
  if (!response.ok) throw new Error('本地音标词表不可用');
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return '\n' + await new Response(stream).text() + '\n';
}

export async function lookupPronunciation(word) {
  if (typeof word !== 'string' || !/^[a-z][a-z'-]{0,59}$/i.test(word)) return [];
  const key = '\n' + word.toLowerCase() + '\t';
  return (await Promise.all(['UK', 'US'].map(async region => {
    if (!wordlists.has(region)) wordlists.set(region, loadWordlist(region));
    try {
      const data = await wordlists.get(region);
      const offset = data.indexOf(key);
      if (offset === -1) return null;
      const start = offset + key.length;
      return { region, ipa: data.slice(start, data.indexOf('\n', start)).trim() };
    } catch {
      wordlists.delete(region);
      return null;
    }
  }))).filter(Boolean);
}
