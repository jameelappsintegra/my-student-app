// A paged list from the API.
//  - Normal (tablet / desktop): shows one page at a time.
//  - `append` (phones): pages pile up as you scroll, and "reload" (after
//    an action) refreshes every page already shown, so nothing goes stale.
// `fetcher(page)` returns { data, pagination }. `deps` are the filters; a
// change starts again at page 1 (the page itself resets `page` to 1).
// `itemsKey` names the array inside `data` when the list isn't `data` itself.
import { useEffect, useRef, useState } from "react";

const itemsOf = (data, key) => (key ? data?.[key] : data) || [];

function merge(pages, key) {
  const nums = Object.keys(pages).map(Number).sort((a, b) => a - b);
  if (!nums.length) return null;
  const seen = new Set();
  const items = [];
  for (const n of nums) {
    for (const it of itemsOf(pages[n], key)) {
      const id = it?.id ?? JSON.stringify(it);
      if (!seen.has(id)) { seen.add(id); items.push(it); }
    }
  }
  const last = pages[nums[nums.length - 1]];
  return key ? { ...last, [key]: items } : items;
}

export default function usePagedApi(fetcher, deps, { page = 1, append = false, itemsKey } = {}) {
  const [state, setState] = useState({ pages: {}, pagination: null, loading: true, error: null, shownPage: page });
  const [reloadKey, setReloadKey] = useState(0);
  const last = useRef({ depsKey: null, reloadKey: 0 });
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;
  const depsKey = JSON.stringify(deps);

  useEffect(() => {
    let cancelled = false;
    const isReload = last.current.reloadKey !== reloadKey;
    const depsChanged = last.current.depsKey !== depsKey;
    last.current = { depsKey, reloadKey };
    // Which pages to fetch, and whether they replace what's shown.
    const fresh = !append || page === 1 || depsChanged;
    const wanted = append && isReload && !depsChanged ? Array.from({ length: page }, (_, i) => i + 1) : [page];
    setState((s) => ({ ...s, loading: true, error: null }));
    Promise.all(wanted.map((p) => fetchRef.current(p)))
      .then((results) => {
        if (cancelled) return;
        setState((s) => {
          const base = fresh || wanted.length > 1 ? {} : s.pages;
          const pages = { ...base };
          wanted.forEach((p, i) => { pages[p] = results[i].data; });
          return { pages, pagination: results[results.length - 1].pagination || null, loading: false, error: null, shownPage: page };
        });
      })
      .catch((error) => {
        if (!cancelled) setState((s) => ({ ...s, loading: false, error }));
      });
    return () => { cancelled = true; };
  }, [depsKey, page, reloadKey, append]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = append ? merge(state.pages, itemsKey) : state.pages[state.shownPage] ?? merge(state.pages, itemsKey);
  return {
    data,
    pagination: state.pagination,
    loading: state.loading,
    // Loading the next page under a list that's already shown.
    loadingMore: append && state.loading && page > 1,
    error: state.error,
    reload: () => setReloadKey((k) => k + 1),
  };
}
