/** True when index.html switched on lite mode (slow connection, data saver or a low-memory device). */
export const isLite = () => typeof document !== "undefined" && document.documentElement.classList.contains("lite");

/** True on phones and tablets (touch is the main input). */
export const isTouch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/** Phones and lite mode get the cheaper version of heavy effects. */
export const isLowPower = () => isLite() || isTouch();
