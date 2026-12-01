/*
 * Almacenamiento local del chatbot MKastro.
 *
 * Cumple el aviso de privacidad ("Este chatbot no almacena información
 * personal"): aquí solo se guardan preferencias de la interfaz y métricas
 * anónimas de uso. Nunca se guardan nombres, alquileres, montos, mensajes
 * escritos ni archivos de comprobantes.
 *
 * Se guarda en localStorage de este navegador. Si no está disponible
 * (modo privado estricto, políticas del navegador), se usa memoria y
 * los datos se pierden al cerrar la pestaña.
 */
(function () {
  "use strict";

  var PREFIJO = "mkastro.chatbot.v1.";
  var CLAVE_PREFERENCIAS = PREFIJO + "preferencias";
  var CLAVE_METRICAS = PREFIJO + "metricas";
  var CLAVE_CONTADOR = PREFIJO + "contadorSesiones";

  var PREFERENCIAS_INICIALES = {
    tema: "sistema",          // "sistema" | "claro" | "oscuro"
    avisos: "activos",        // "activos" | "pausados" | "desactivados"
    avisosPausaHasta: null    // marca de tiempo (ms) o null
  };

  var memoria = {};

  function disponible() {
    try {
      var prueba = PREFIJO + "prueba";
      window.localStorage.setItem(prueba, "1");
      window.localStorage.removeItem(prueba);
      return true;
    } catch (e) {
      return false;
    }
  }

  var usaLocalStorage = disponible();

  function leer(clave, porDefecto) {
    try {
      var crudo = usaLocalStorage ? window.localStorage.getItem(clave) : memoria[clave];
      return crudo == null ? porDefecto : JSON.parse(crudo);
    } catch (e) {
      return porDefecto;
    }
  }

  function escribir(clave, valor) {
    var texto = JSON.stringify(valor);
    if (usaLocalStorage) {
      try {
        window.localStorage.setItem(clave, texto);
        return;
      } catch (e) {
        usaLocalStorage = false; // cuota llena o bloqueado: seguimos en memoria
      }
    }
    memoria[clave] = texto;
  }

  function borrar(clave) {
    if (usaLocalStorage) {
      try { window.localStorage.removeItem(clave); } catch (e) { /* sin efecto */ }
    }
    delete memoria[clave];
  }

  /* ---------- Preferencias ---------- */

  function obtenerPreferencias() {
    var guardadas = leer(CLAVE_PREFERENCIAS, {});
    var prefs = {};
    Object.keys(PREFERENCIAS_INICIALES).forEach(function (k) {
      prefs[k] = Object.prototype.hasOwnProperty.call(guardadas, k) ? guardadas[k] : PREFERENCIAS_INICIALES[k];
    });
    // Una pausa vencida vuelve a dejar los avisos activos.
    if (prefs.avisos === "pausados" && prefs.avisosPausaHasta && Date.now() > prefs.avisosPausaHasta) {
      prefs.avisos = "activos";
      prefs.avisosPausaHasta = null;
      escribir(CLAVE_PREFERENCIAS, prefs);
    }
    return prefs;
  }

  function guardarPreferencia(clave, valor) {
    if (!Object.prototype.hasOwnProperty.call(PREFERENCIAS_INICIALES, clave)) return;
    var prefs = obtenerPreferencias();
    prefs[clave] = valor;
    escribir(CLAVE_PREFERENCIAS, prefs);
  }

  /* ---------- Métricas anónimas de usabilidad ---------- */

  // Número de sesión correlativo (Sesión 1, 2, 3…) para el test con usuarios.
  function nuevaSesion(perfil) {
    var numero = leer(CLAVE_CONTADOR, 0) + 1;
    escribir(CLAVE_CONTADOR, numero);
    return { numero: numero, perfil: perfil, inicio: Date.now() };
  }

  /*
   * registro = {
   *   sesion: 3, perfil: "A",
   *   tarea: "Enviar comprobante",
   *   camino: "atajo" | "menú",
   *   inicio: ms, fin: ms, duracionMs: n,
   *   resultado: "completada" | "cancelada" | "abandonada",
   *   pasos: n, errores: n
   * }
   */
  function registrarTarea(registro) {
    var lista = leer(CLAVE_METRICAS, []);
    lista.push({
      sesion: registro.sesion,
      perfil: registro.perfil,
      tarea: registro.tarea,
      camino: registro.camino,
      inicio: registro.inicio,
      fin: registro.fin,
      duracionMs: registro.fin - registro.inicio,
      resultado: registro.resultado,
      pasos: registro.pasos,
      errores: registro.errores
    });
    escribir(CLAVE_METRICAS, lista);
  }

  function obtenerMetricas() {
    return leer(CLAVE_METRICAS, []);
  }

  function borrarMetricas() {
    borrar(CLAVE_METRICAS);
    borrar(CLAVE_CONTADOR);
  }

  function campoCSV(valor) {
    var texto = valor == null ? "" : String(valor);
    return /[",;\n]/.test(texto) ? '"' + texto.replace(/"/g, '""') + '"' : texto;
  }

  function metricasCSV() {
    var columnas = ["sesion", "perfil", "tarea", "camino", "resultado", "duracion_s", "pasos", "errores", "inicio"];
    var filas = obtenerMetricas().map(function (r) {
      return [
        r.sesion, r.perfil, r.tarea, r.camino, r.resultado,
        (r.duracionMs / 1000).toFixed(1), r.pasos, r.errores,
        new Date(r.inicio).toISOString()
      ].map(campoCSV).join(",");
    });
    return [columnas.join(",")].concat(filas).join("\n");
  }

  window.MK = window.MK || {};
  window.MK.almacen = {
    persistente: function () { return usaLocalStorage; },
    obtenerPreferencias: obtenerPreferencias,
    guardarPreferencia: guardarPreferencia,
    nuevaSesion: nuevaSesion,
    registrarTarea: registrarTarea,
    obtenerMetricas: obtenerMetricas,
    borrarMetricas: borrarMetricas,
    metricasCSV: metricasCSV
  };
})();
