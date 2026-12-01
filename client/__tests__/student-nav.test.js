import { swipeHandlers } from "../lib/studentNav";

const touch = (target, x, y) => ({ target, touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] });

test("a quick sideways swipe moves to the next or previous student", () => {
  const onSwipe = jest.fn();
  const h = swipeHandlers(onSwipe);
  const el = document.createElement("div");
  h.onTouchStart(touch(el, 300, 400)); h.onTouchEnd(touch(el, 120, 410));
  expect(onSwipe).toHaveBeenLastCalledWith("next");
  h.onTouchStart(touch(el, 100, 400)); h.onTouchEnd(touch(el, 280, 395));
  expect(onSwipe).toHaveBeenLastCalledWith("prev");
});

test("scrolling, short moves and swipes on tab bars or fields don't change student", () => {
  const onSwipe = jest.fn();
  const h = swipeHandlers(onSwipe);
  const el = document.createElement("div");
  h.onTouchStart(touch(el, 200, 600)); h.onTouchEnd(touch(el, 150, 200)); // mostly vertical
  h.onTouchStart(touch(el, 200, 400)); h.onTouchEnd(touch(el, 160, 400)); // too short
  const bar = document.createElement("div"); bar.className = "tabs-scroll";
  const tab = document.createElement("button"); bar.appendChild(tab);
  h.onTouchStart(touch(tab, 300, 400)); h.onTouchEnd(touch(tab, 100, 400));
  const input = document.createElement("input");
  h.onTouchStart(touch(input, 300, 400)); h.onTouchEnd(touch(input, 100, 400));
  expect(onSwipe).not.toHaveBeenCalled();
});
