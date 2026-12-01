import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import usePagedApi from "../hooks/usePagedApi";
import { LoadMore } from "../components/common";

// 25 rows, 10 a page.
const fetcher = jest.fn((page) => Promise.resolve({
  data: Array.from({ length: page < 3 ? 10 : 5 }, (_, i) => ({ id: `r${(page - 1) * 10 + i + 1}` })),
  pagination: { page, totalPages: 3, total: 25 },
}));
beforeEach(() => fetcher.mockClear());

test("phones: pages pile up, a reload refreshes every page shown, a new filter starts again", async () => {
  const { result, rerender } = renderHook(({ page, filter }) => usePagedApi(fetcher, [filter], { page, append: true }), { initialProps: { page: 1, filter: "a" } });
  await waitFor(() => expect(result.current.data).toHaveLength(10));
  rerender({ page: 2, filter: "a" });
  await waitFor(() => expect(result.current.data).toHaveLength(20));
  expect(result.current.data[19].id).toBe("r20");
  rerender({ page: 3, filter: "a" });
  await waitFor(() => expect(result.current.data).toHaveLength(25));
  // After an action, every page shown so far is fetched again.
  fetcher.mockClear();
  act(() => result.current.reload());
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.data).toHaveLength(25);
  // A new filter starts again from the first page.
  rerender({ page: 1, filter: "b" });
  await waitFor(() => expect(result.current.data).toHaveLength(10));
});

test("tablet and desktop: one page at a time", async () => {
  const { result, rerender } = renderHook(({ page }) => usePagedApi(fetcher, [], { page }), { initialProps: { page: 1 } });
  await waitFor(() => expect(result.current.data).toHaveLength(10));
  rerender({ page: 3 });
  await waitFor(() => expect(result.current.data).toHaveLength(5));
  expect(result.current.data[0].id).toBe("r21");
});

test("lists inside an object (like the audit log) keep the other fields", async () => {
  const f = jest.fn((page) => Promise.resolve({ data: { items: [{ id: `e${page}` }], events: ["login"] }, pagination: { page, totalPages: 2, total: 2 } }));
  const { result, rerender } = renderHook(({ page }) => usePagedApi(f, [], { page, append: true, itemsKey: "items" }), { initialProps: { page: 1 } });
  await waitFor(() => expect(result.current.data?.items).toHaveLength(1));
  rerender({ page: 2 });
  await waitFor(() => expect(result.current.data.items.map((x) => x.id)).toEqual(["e1", "e2"]));
  expect(result.current.data.events).toEqual(["login"]);
});

test("the end of the list offers more, then says everything is shown", async () => {
  const user = userEvent.setup();
  const onMore = jest.fn();
  const { rerender } = render(<LoadMore pagination={{ page: 1, totalPages: 3, total: 25 }} onMore={onMore} />);
  await user.click(screen.getByRole("button", { name: "Show more" }));
  expect(onMore).toHaveBeenCalled();
  rerender(<LoadMore pagination={{ page: 2, totalPages: 3, total: 25 }} onMore={onMore} loading />);
  expect(screen.getByText("Loading more…")).toBeInTheDocument();
  rerender(<LoadMore pagination={{ page: 3, totalPages: 3, total: 25 }} onMore={onMore} />);
  expect(screen.getByText("All 25 shown")).toBeInTheDocument();
});
