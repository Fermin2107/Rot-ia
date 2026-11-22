// Registro del service worker sólo en producción (en desarrollo complica el recargado).
export function register() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${process.env.PUBLIC_URL}/service-worker.js`)
      .catch((e) => console.warn("Service worker no registrado:", e));
  });
}
