/** True when index.html switched on lite mode (slow connection, data saver or a low-memory device). */
export const isLite = () => typeof document !== "undefined" && document.documentElement.classList.contains("lite");
