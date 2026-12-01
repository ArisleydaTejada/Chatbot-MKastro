/*
 * Chatbot MKastro: interfaz y flujos de conversación.
 *
 * Rutas críticas:
 *   Informativa ......... Pagos y vencimientos, Estado, Documentos
 *   Acción .............. Enviar comprobante, Solicitar un alquiler
 *   Recuperación ........ "No entendí", mensajes ambiguos, archivo no válido
 */
(function () {
  "use strict";

  var D = window.MK.datos;
  var M = window.MK.motor;
  var A = window.MK.almacen;

  /* =========================================================
   * Utilidades
   * ======================================================= */

  function esc(texto) {
    return String(texto == null ? "" : texto)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function dos(n) { return (n < 10 ? "0" : "") + n; }
  function fecha(d) { return dos(d.getDate()) + "/" + dos(d.getMonth() + 1) + "/" + d.getFullYear(); }
  function fechaCorta(d) { return dos(d.getDate()) + "/" + dos(d.getMonth() + 1); }

  function hora(d) {
    var h = d.getHours(), m = d.getMinutes();
    var sufijo = h < 12 ? "a. m." : "p. m.";
    h = h % 12 || 12;
    return h + ":" + dos(m) + " " + sufijo;
  }

  function diasHasta(d) {
    return Math.round((d - D.dia(0)) / 86400000);
  }

  function relativo(d) {
    var n = diasHasta(d);
    if (n === 0) return "hoy";
    if (n === 1) return "mañana";
    if (n === -1) return "ayer";
    return n > 1 ? "en " + n + " días" : "hace " + (-n) + " días";
  }

  function dinero(n) {
    return "RD$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function capital(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  // "de la mezcladora" / "del compactador"
  function delEquipo(corto) { return /a$/.test(corto) ? "de la " + corto : "del " + corto; }

  function tamano(bytes) {
    return bytes >= 1048576 ? (bytes / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
  }

  function esperar(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var reducirMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* =========================================================
   * Íconos (set de líneas, un solo estilo) e insignias de estado
   * ======================================================= */

  var ICONOS = {
    disponible: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
    "en-uso": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.6" class="relleno"/>',
    pendiente: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
    vencido: '<path d="M12 3.8 2.6 20h18.8z"/><path d="M12 10v4.4"/><path d="M12 17.3v.1"/>',
    critico: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
    mantenimiento: '<path d="M14.6 6.4a4 4 0 0 0-5.2 5.2l-5.6 5.6a1.5 1.5 0 0 0 2.1 2.1l5.6-5.6a4 4 0 0 0 5.2-5.2l-2.4 2.4-2.2-.3-.3-2.2z"/>',
    neutro: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
    escudo: '<path d="M12 3 5 6v5.2c0 4.3 2.9 8.2 7 9.3 4.1-1.1 7-5 7-9.3V6z"/><path d="m9 12 2 2 4-4"/>',
    campana: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    clip: '<path d="m19.5 11.5-7.6 7.6a4.8 4.8 0 0 1-6.8-6.8l8.2-8.2a3.2 3.2 0 0 1 4.5 4.5l-8.2 8.2a1.6 1.6 0 0 1-2.3-2.3l7.6-7.6"/>',
    archivo: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    enviar: '<path d="M21 3 10.5 13.5"/><path d="M21 3 14.5 21l-4-7.5L3 9.5z"/>',
    telefono: '<path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2 4 1.5V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'
  };

  function icono(nombre, clase) {
    return '<svg class="icono' + (clase ? " " + clase : "") + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONOS[nombre] + "</svg>";
  }

  // Mapa único estado → rol (paleta «Acero y Señal», sección 6).
  var ROL = {
    "Disponible": "disponible", "Cerrado": "disponible", "Pagada": "disponible", "Pagado": "disponible",
    "Al día": "disponible", "Aceptado": "disponible", "Aprobada": "disponible",
    "Alquilado": "en-uso", "Confirmado": "en-uso", "Entregado": "en-uso", "En curso": "en-uso",
    "Devuelto": "en-uso", "Emitida": "en-uso",
    "Reservado": "pendiente", "Pendiente": "pendiente", "En validación": "pendiente",
    "Pendiente de validación": "pendiente", "Pendiente de aprobación": "pendiente",
    "Atrasado": "vencido", "Vencido": "vencido",
    "Cancelado": "critico", "Rechazado": "critico", "No disponible": "critico",
    "En mantenimiento": "mantenimiento"
  };

  function insignia(estadoTexto, textoVisible) {
    var rol = ROL[estadoTexto] || "neutro";
    var texto = textoVisible || (estadoTexto === "En validación" ? "Pendiente de validación" : estadoTexto);
    return '<span class="insignia insignia--' + rol + '">' + icono(rol) + "<span>" + esc(texto) + "</span></span>";
  }

  /* =========================================================
   * Estado de la conversación (solo en memoria)
   * ======================================================= */

  var estado;

  function estadoInicial() {
    return {
      clientes: D.clientes(),   // copias nuevas: reiniciar deshace la demo
      cliente: null,
      sesion: null,
      pila: [],                 // historial de pantallas para "Atrás"
      vigente: null,            // { lista, grupo, captura, pista } opciones activas
      enfocarOpciones: false,
      fallos: 0,                // "no entendí" seguidos
      contexto: { alquiler: null },
      flujo: null,              // { tipo: "comprobante" | "solicitud", datos: {} }
      tarea: null,              // métrica en curso
      urls: [],                 // vistas previas de imágenes (se liberan al reiniciar)
      contadores: { acuse: 4100, solicitud: 2040 }
    };
  }

  /* =========================================================
   * DOM: mensajes, opciones, indicador de escritura
   * ======================================================= */

  var $chat = document.getElementById("chat");
  var $mensajes = document.getElementById("mensajes");
  var $formulario = document.getElementById("formulario");
  var $entrada = document.getElementById("entrada");
  var $rapidos = document.getElementById("barra-rapida");
  var $archivo = document.getElementById("archivo");
  var $cliente = document.getElementById("cliente-actual");
  var $btnTema = document.getElementById("btn-tema");
  var $btnReiniciar = document.getElementById("btn-reiniciar");

  function desplazar() {
    $chat.scrollTo({ top: $chat.scrollHeight, behavior: reducirMovimiento.matches ? "auto" : "smooth" });
  }

  function mensajeBot(html) {
    var el = document.createElement("div");
    el.className = "mensaje mensaje--bot";
    el.innerHTML = '<span class="solo-lector">MKastro dice: </span><div class="burbuja">' + html + "</div>";
    $mensajes.appendChild(el);
    desplazar();
    return el;
  }

  function mensajeUsuario(texto, iconoNombre) {
    var el = document.createElement("div");
    el.className = "mensaje mensaje--usuario";
    var burbuja = document.createElement("div");
    burbuja.className = "burbuja";
    if (iconoNombre) burbuja.insertAdjacentHTML("beforeend", icono(iconoNombre));
    var span = document.createElement("span");
    span.textContent = texto;
    burbuja.appendChild(span);
    el.innerHTML = '<span class="solo-lector">Tú: </span>';
    el.appendChild(burbuja);
    $mensajes.appendChild(el);
    desplazar();
  }

  function indicador(texto, conProgreso, ms) {
    var el = document.createElement("div");
    el.className = "mensaje mensaje--bot mensaje--pensando";
    el.innerHTML =
      '<div class="burbuja burbuja--pensando">' +
      (conProgreso
        ? '<span class="progreso" aria-hidden="true"><span class="progreso__barra" style="animation-duration:' + ms + 'ms"></span></span>'
        : '<span class="puntos" aria-hidden="true"><span></span><span></span><span></span></span>') +
      "<span>" + esc(texto) + "</span></div>";
    $mensajes.appendChild(el);
    desplazar();
    return esperar(ms).then(function () { el.remove(); });
  }

  // Heurística #1: el usuario siempre sabe que el bot está procesando.
  function pensar(texto, ms) { return indicador(texto || "Escribiendo…", false, ms || 600); }
  function progreso(texto, ms) { return indicador(texto, true, ms || 1200); }

  /*
   * Opciones (botones). Solo el último grupo está activo: los anteriores se
   * desactivan para que el usuario no dude entre botones viejos y vigentes.
   * opcion = { texto, descripcion?, alias?, variante?, icono?, sincrono?, accion }
   */
  function mostrarOpciones(lista, mensaje, extra) {
    desactivarOpciones();
    extra = extra || {};
    var grupo = document.createElement("div");
    grupo.className = "opciones";
    grupo.setAttribute("role", "group");
    grupo.setAttribute("aria-label", "Opciones");
    lista.forEach(function (op) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "opcion" + (op.variante === "primaria" ? " opcion--primaria" : "") + (op.descripcion ? " opcion--doble" : "");
      b.innerHTML = (op.icono ? icono(op.icono) : "") +
        '<span class="opcion__texto">' + esc(op.texto) + "</span>" +
        (op.descripcion ? '<span class="opcion__desc">' + esc(op.descripcion) + "</span>" : "");
      b.addEventListener("click", function () {
        if (!estado.vigente || estado.vigente.grupo !== grupo) return;
        alElegir(op, grupo);
      });
      grupo.appendChild(b);
    });
    mensaje.appendChild(grupo);
    estado.vigente = { lista: lista, grupo: grupo, captura: extra.captura || null, pista: extra.pista || null, mensaje: mensaje };
    if (estado.enfocarOpciones && lista.length) {
      estado.enfocarOpciones = false;
      grupo.querySelector("button").focus({ preventScroll: true });
    }
    desplazar();
  }

  function desactivarOpciones() {
    var v = estado.vigente;
    if (!v) return;
    if (v.grupo.contains(document.activeElement)) estado.enfocarOpciones = true;
    v.grupo.classList.add("opciones--inactivas");
    Array.prototype.forEach.call(v.grupo.querySelectorAll("button"), function (b) { b.disabled = true; });
    estado.vigente = null;
  }

  /* Cola: las respuestas salen en orden aunque el usuario toque rápido. */
  var cola = Promise.resolve();
  function encolar(fn) {
    cola = cola.then(fn).catch(function (e) {
      console.error(e);
      var el = mensajeBot("<p>Algo salió mal de nuestro lado. Puedes volver al menú y seguir.</p>");
      mostrarOpciones([opcionMenu()], el);
    });
    return cola;
  }

  function alElegir(op) {
    if (op.sincrono) { op.accion(); return; }
    desactivarOpciones();
    encolar(function () {
      mensajeUsuario(op.eco || op.texto);
      contarPaso();
      estado.fallos = 0;
      return op.accion();
    });
  }

  /* =========================================================
   * Métricas de usabilidad (Tiempo en Tarea y Tasa de Éxito)
   * ======================================================= */

  function iniciarTarea(nombre, camino) {
    if (estado.tarea && estado.tarea.nombre === nombre) return;
    cerrarTarea("abandonada");
    estado.tarea = { nombre: nombre, camino: camino, inicio: Date.now(), pasos: 1, errores: 0 };
  }

  function contarPaso() { if (estado.tarea) estado.tarea.pasos++; }

  function cerrarTarea(resultado) {
    var t = estado.tarea;
    if (!t || !estado.sesion) { estado.tarea = null; return; }
    A.registrarTarea({
      sesion: estado.sesion.numero, perfil: estado.sesion.perfil,
      tarea: t.nombre, camino: t.camino, inicio: t.inicio, fin: Date.now(),
      resultado: resultado, pasos: t.pasos, errores: t.errores
    });
    estado.tarea = null;
  }

  function completarTarea() { cerrarTarea("completada"); }

  /* =========================================================
   * Navegación (Regla 7: Menú, Atrás, Cancelar y Reiniciar)
   * ======================================================= */

  var P = {}; // pantallas

  function ir(id, args, opciones) {
    opciones = opciones || {};
    if (opciones.raiz) estado.pila = [{ id: "menu", args: {} }];
    estado.pila.push({ id: id, args: args || {} });
    return P[id](args || {});
  }

  // Sustituye la pantalla actual (no deja un paso vacío en el historial).
  function reemplazar(id, args) {
    estado.pila.pop();
    return ir(id, args);
  }

  function volver() {
    if (estado.pila.length <= 1) return irMenu();
    estado.pila.pop();
    var previo = estado.pila[estado.pila.length - 1];
    if (estado.flujo && P[previo.id].flujo !== estado.flujo.tipo) {
      cerrarTarea("cancelada");
      estado.flujo = null;
    }
    return P[previo.id](previo.args);
  }

  function irMenu() {
    if (estado.flujo) { cerrarTarea("cancelada"); estado.flujo = null; }
    estado.pila = [{ id: "menu", args: {} }];
    return P.menu({});
  }

  function opcionMenu() { return { texto: "Menú", alias: ["menu"], accion: irMenu }; }
  function opcionCancelar() { return { texto: "Cancelar", alias: ["no"], accion: function () { return control("cancelar"); } }; }

  function control(comando) {
    if (comando === "menu") return irMenu();
    if (comando === "atras") return volver();
    if (comando === "reiniciar") return reiniciar();
    // cancelar
    var el;
    if (estado.flujo) {
      var tipo = estado.flujo.tipo;
      cerrarTarea("cancelada");
      estado.flujo = null;
      el = mensajeBot("<p>Listo, cancelé " + (tipo === "comprobante" ? "el envío del comprobante" : "la solicitud") + ". No se envió nada.</p><p>¿Qué necesitas?</p>");
    } else {
      el = mensajeBot("<p>No hay nada en curso que cancelar.</p><p>¿Qué necesitas?</p>");
    }
    estado.pila = [{ id: "menu", args: {} }];
    mostrarOpciones(opcionesMenu("menú"), el);
  }

  /* =========================================================
   * Consultas sobre los datos del cliente
   * ======================================================= */

  function alquileresActivos() {
    return estado.cliente.alquileres.filter(function (a) { return a.estado !== "Cerrado" && a.estado !== "Devuelto"; });
  }
  function buscarAlquiler(id) {
    return estado.cliente.alquileres.filter(function (a) { return a.id === id; })[0] || null;
  }
  function buscarPago(id) {
    return estado.cliente.pagos.filter(function (p) { return p.id === id; })[0] || null;
  }
  function pagosPorPagar() {
    return estado.cliente.pagos.filter(function (p) { return p.estado === "Pendiente" || p.estado === "Vencido"; })
      .sort(function (a, b) { return a.vence - b.vence; });
  }
  function todosEquipos() {
    return D.categorias.reduce(function (acc, c) { return acc.concat(c.equipos); }, []);
  }
  function buscarEquipo(id) {
    return todosEquipos().filter(function (e) { return e.id === id; })[0] || null;
  }
  function buscarCategoria(id) {
    return D.categorias.filter(function (c) { return c.id === id; })[0] || null;
  }
  function cortoDePago(p) {
    var a = buscarAlquiler(p.alquiler);
    return a ? a.corto : "alquiler";
  }

  /* =========================================================
   * Entrada de intenciones (menú, atajos y texto libre)
   * ======================================================= */

  function opcionesMenu(camino) {
    // Cinco opciones (Ley de Hick), ordenadas por frecuencia de uso.
    return [
      { texto: "Pagos y vencimientos", alias: ["pagos"], accion: function () { return entrar("pagos", camino); } },
      { texto: "Estado de mis alquileres", alias: ["estado"], accion: function () { return entrar("estado", camino); } },
      { texto: "Enviar comprobante", alias: ["comprobante"], accion: function () { return entrar("comprobante", camino); } },
      { texto: "Solicitar un alquiler", alias: ["alquilar", "solicitar"], accion: function () { return entrar("solicitar", camino); } },
      { texto: "Mis documentos", alias: ["documentos", "papeles"], accion: function () { return entrar("documentos", camino); } }
    ];
  }

  function entrar(intencion, camino, extra) {
    extra = extra || {};
    switch (intencion) {
      case "estado":
        estado.flujo = null;
        iniciarTarea("Consultar estado", camino);
        if (extra.alquiler) return ir("estadoDetalle", { id: extra.alquiler.id }, { raiz: true });
        return ir("estado", { camino: camino }, { raiz: true });
      case "pagos":
        estado.flujo = null;
        iniciarTarea("Consultar pagos", camino);
        return ir("pagos", {}, { raiz: true });
      case "comprobante":
        iniciarTarea("Enviar comprobante", camino);
        if (extra.alquiler) estado.contexto.alquiler = extra.alquiler.id;
        estado.flujo = { tipo: "comprobante", datos: {} };
        return ir("compPago", {}, { raiz: true });
      case "solicitar":
        iniciarTarea("Solicitar alquiler", camino);
        estado.flujo = { tipo: "solicitud", datos: {} };
        if (extra.equipo) {
          // Historial como si hubiera elegido categoría y equipo, para que "Atrás" tenga sentido.
          estado.pila = [{ id: "menu", args: {} }, { id: "solCategoria", args: {} }, { id: "solEquipo", args: { cat: extra.equipo.categoria } }];
          return elegirEquipo(extra.equipo);
        }
        return ir("solCategoria", {}, { raiz: true });
      case "documentos":
        estado.flujo = null;
        iniciarTarea("Consultar documento", camino);
        if (extra.tipo) return ir("docLista", { tipo: extra.tipo }, { raiz: true });
        return ir("documentos", {}, { raiz: true });
      case "avisos":
        return ir("avisos", {});
      case "contacto":
        return ir("contacto", {});
      case "ayuda":
        return ir("ayuda", {});
      case "saludo":
        return saludo();
      case "gracias":
        return gracias();
      case "despedida":
        return despedida();
    }
  }

  var NOMBRE_INTENCION = {
    pagos: "ver tus pagos", comprobante: "enviar un comprobante", estado: "ver el estado de tus alquileres",
    solicitar: "solicitar un alquiler", documentos: "ver tus documentos", avisos: "configurar tus avisos",
    contacto: "hablar con alguien", ayuda: "ver la ayuda"
  };

  // Mensaje ambiguo: se pide precisión en vez de adivinar.
  function ambiguo(intenciones) {
    var a = intenciones[0], b = intenciones[1];
    var el = mensajeBot("<p>¿Quieres " + NOMBRE_INTENCION[a] + " o " + NOMBRE_INTENCION[b] + "?</p>");
    mostrarOpciones([
      { texto: capital(NOMBRE_INTENCION[a]), accion: function () { return entrar(a, "atajo"); } },
      { texto: capital(NOMBRE_INTENCION[b]), accion: function () { return entrar(b, "atajo"); } },
      opcionMenu()
    ], el);
  }

  // Heurística #9: no culpar, explicar y ofrecer salidas.
  function noEntendi(vigente) {
    estado.fallos++;
    if (estado.tarea) estado.tarea.errores++;
    var el;
    if (estado.fallos >= 2) {
      estado.fallos = 0;
      el = mensajeBot("<p>Parece que no logro entenderte. Elige una opción o habla con una persona de la empresa.</p>");
      mostrarOpciones([
        { texto: "Pagos y vencimientos", accion: function () { return entrar("pagos", "menú"); } },
        { texto: "Estado de mis alquileres", accion: function () { return entrar("estado", "menú"); } },
        { texto: "Enviar comprobante", accion: function () { return entrar("comprobante", "menú"); } },
        { texto: "Ver todo el menú", accion: irMenu },
        { texto: "Hablar con alguien", icono: "telefono", accion: function () { return ir("contacto", {}); } }
      ], el);
      return;
    }
    if (vigente) {
      el = mensajeBot("<p>No entendí, ¿podrías reformularlo?</p><p class=\"nota\">" + (vigente.pista || "También puedes elegir una de estas opciones:") + "</p>");
      mostrarOpciones(vigente.lista, el, { captura: vigente.captura, pista: vigente.pista });
      return;
    }
    el = mensajeBot("<p>No entendí, ¿podrías reformularlo?</p><p class=\"nota\">Prueba con una de estas opciones:</p>");
    mostrarOpciones([
      { texto: "Pagos y vencimientos", accion: function () { return entrar("pagos", "menú"); } },
      { texto: "Estado de mis alquileres", accion: function () { return entrar("estado", "menú"); } },
      { texto: "Enviar comprobante", accion: function () { return entrar("comprobante", "menú"); } },
      opcionMenu()
    ], el);
  }

  function procesarTexto(texto) {
    var limpio = texto.trim();
    if (!limpio) return;
    var vigente = estado.vigente;
    desactivarOpciones();
    estado.enfocarOpciones = false; // quien escribe sigue en el campo de texto

    encolar(function () {
      mensajeUsuario(limpio);
      contarPaso();

      // Antes de elegir cliente solo valen las opciones de la pantalla inicial.
      if (!estado.cliente) {
        var inicial = vigente && M.elegirOpcion(limpio, vigente.lista);
        if (inicial) return inicial.accion();
        var aviso = mensajeBot("<p>Para empezar, elige uno de los clientes de prueba.</p>");
        return mostrarOpciones(vigente ? vigente.lista : [], aviso);
      }

      var r = M.interpretar(limpio);

      if (r.tipo === "control") { estado.fallos = 0; return control(r.comando); }

      if (vigente && vigente.captura) {
        var manejado = vigente.captura(limpio);
        if (manejado) { estado.fallos = 0; return manejado === true ? undefined : manejado; }
      }

      if (vigente) {
        var op = M.elegirOpcion(limpio, vigente.lista.filter(function (o) { return !o.sincrono; }));
        if (op) { estado.fallos = 0; return op.accion(); }
      }

      var activos = alquileresActivos();

      if (r.tipo === "intencion") {
        estado.fallos = 0;
        var i = r.intencion;
        if (i === "estado" || i === "comprobante") {
          var mencion = M.buscarMencionados(r.texto, activos);
          return entrar(i, "atajo", mencion.length === 1 ? { alquiler: mencion[0] } : {});
        }
        if (i === "solicitar") {
          var eqs = M.buscarMencionados(r.texto, todosEquipos());
          return entrar("solicitar", "atajo", eqs.length === 1 ? { equipo: eqs[0] } : {});
        }
        if (i === "documentos") return entrar("documentos", "atajo", { tipo: M.detectarDocumento(r.texto) });
        // Un saludo o un "gracias" a mitad de un paso no rompe el flujo.
        if ((i === "saludo" || i === "gracias") && estado.flujo && vigente) {
          var sigue = mensajeBot("<p>" + (i === "saludo" ? "¡Hola! " : "Con gusto. ") + "Sigamos donde íbamos.</p>");
          return mostrarOpciones(vigente.lista, sigue, { captura: vigente.captura, pista: vigente.pista });
        }
        return entrar(i, "atajo");
      }

      if (r.tipo === "ambiguo") { estado.fallos = 0; return ambiguo(r.opciones); }

      // Sin intención clara: ¿nombró un equipo? ("la mezcladora")
      var suyos = M.buscarMencionados(r.texto, activos);
      if (suyos.length === 1) { estado.fallos = 0; return entrar("estado", "atajo", { alquiler: suyos[0] }); }
      var catalogo = M.buscarMencionados(r.texto, todosEquipos());
      if (catalogo.length === 1) { estado.fallos = 0; return entrar("solicitar", "atajo", { equipo: catalogo[0] }); }

      return noEntendi(vigente);
    });
  }

  /* =========================================================
   * Pantallas: inicio, bienvenida y menú
   * ======================================================= */

  P.inicio = function () {
    $rapidos.hidden = true;
    $cliente.textContent = "Asistente de alquileres";
    mensajeBot(
      '<div class="aviso">' + icono("escudo") +
      '<div><p class="aviso__titulo">Este chatbot no almacena información personal.</p>' +
      '<p class="aviso__nota">Solo recuerda en este navegador el tema, tus avisos y datos anónimos de uso para mejorar el servicio.</p></div></div>'
    );
    return pensar(null, 450).then(function () {
      var el = mensajeBot(
        "<p>Hola, soy el asistente de <strong>MKastro</strong>. Te ayudo con tus alquileres, pagos y comprobantes.</p>" +
        '<p class="nota">Demostración: elige un cliente de prueba.</p>'
      );
      mostrarOpciones(estado.clientes.map(function (c) {
        return { texto: c.nombre, descripcion: c.resumen, accion: function () { return elegirCliente(c); } };
      }), el);
    });
  };

  function elegirCliente(c) {
    estado.cliente = c;
    estado.sesion = A.nuevaSesion(c.perfil);
    estado.contexto = { alquiler: null };
    $cliente.textContent = "Cliente de prueba: " + c.nombre;
    $rapidos.hidden = false;
    return pensar(null, 400).then(function () {
      var nombre = c.nombre.split(" ")[0];
      mensajeBot("<p>Hola, " + esc(nombre) + ".</p>");
      mostrarAvisos();
      estado.pila = [{ id: "menu", args: {} }];
      return P.menu({ pista: true });
    });
  }

  function avisosPendientes() {
    if (A.obtenerPreferencias().avisos !== "activos") return [];
    var lista = [];
    alquileresActivos().forEach(function (a) {
      if (a.estado === "Atrasado") {
        lista.push({ estado: "Atrasado", texto: "Tu alquiler " + delEquipo(a.corto) + " está atrasado: debías devolverlo el " + fechaCorta(a.fin) + " (" + relativo(a.fin) + ")." });
      }
    });
    pagosPorPagar().forEach(function (p) {
      var n = diasHasta(p.vence);
      var sujeto = "El pago " + delEquipo(cortoDePago(p)) + " (" + dinero(p.monto) + ")";
      if (n < 0) lista.push({ estado: "Vencido", texto: sujeto + " venció el " + fechaCorta(p.vence) + " (" + relativo(p.vence) + ")." });
      else if (n <= 7) lista.push({ estado: "Pendiente", texto: sujeto + " vence el " + fechaCorta(p.vence) + ", " + relativo(p.vence) + "." });
    });
    return lista;
  }

  function mostrarAvisos() {
    var lista = avisosPendientes();
    if (!lista.length) return;
    mensajeBot(
      '<p class="rotulo">' + icono("campana") + "Avisos</p>" +
      '<ul class="lista">' + lista.map(function (a) {
        return '<li><div class="lista__fila">' + insignia(a.estado) + "</div><p>" + esc(a.texto) + "</p></li>";
      }).join("") + "</ul>"
    );
  }

  P.menu = function (args) {
    var el = mensajeBot(
      "<p>¿Qué necesitas?</p>" +
      (args.pista ? '<p class="nota">Si ya sabes lo que buscas, escribe una palabra como «pagos» o «estado».</p>' : "")
    );
    mostrarOpciones(opcionesMenu("menú"), el);
  };

  function saludo() {
    var el = mensajeBot("<p>¡Hola, " + esc(estado.cliente.nombre.split(" ")[0]) + "! ¿En qué te ayudo?</p>");
    estado.pila = [{ id: "menu", args: {} }];
    mostrarOpciones(opcionesMenu("menú"), el);
  }

  function gracias() {
    var el = mensajeBot("<p>Con gusto. ¿Necesitas algo más?</p>");
    mostrarOpciones([
      { texto: "Ver el menú", alias: ["si", "sí"], accion: irMenu },
      { texto: "No, eso es todo", alias: ["no", "nada", "nada mas"], accion: despedida }
    ], el);
  }

  /*
   * Despedida. Si hay un envío a medias, primero se pregunta (Regla 7): el
   * usuario decide si sale sin terminar, y sabe que no se envió nada.
   */
  function despedida() {
    var el;
    if (estado.flujo) {
      var queda = estado.flujo.tipo === "comprobante" ? "El comprobante" : "La solicitud";
      var vigente = estado.pila[estado.pila.length - 1];
      el = mensajeBot("<p>Todavía no terminas. " + queda + " no se ha enviado. ¿Quieres salir de todas formas?</p>");
      mostrarOpciones([
        { texto: "Seguir donde iba", variante: "primaria", alias: ["seguir", "no"], accion: function () { return P[vigente.id](vigente.args); } },
        {
          texto: "Salir sin enviar", alias: ["salir", "si", "sí"],
          accion: function () { cerrarTarea("cancelada"); estado.flujo = null; return despedida(); }
        }
      ], el);
      return;
    }

    cerrarTarea("abandonada");
    estado.pila = [{ id: "menu", args: {} }];
    var nombre = estado.cliente.nombre.split(" ")[0];
    // Un último recordatorio, solo si hay algo que vence pronto (sin repetir todos los avisos).
    var proximo = avisosPendientes()[0];
    el = mensajeBot(
      "<p>¡Hasta luego, " + esc(nombre) + "! Gracias por usar el asistente de MKastro.</p>" +
      (proximo ? '<p class="fila-estado">' + insignia(proximo.estado, "Recuerda") + "</p><p>" + esc(proximo.texto) + "</p>" : "") +
      '<p class="nota">Si necesitas algo más, escríbeme cuando quieras.</p>'
    );
    mostrarOpciones([{ texto: "Volver al menú", alias: ["menu", "volver"], accion: irMenu }], el);
  }

  /* =========================================================
   * Ruta informativa: estado del alquiler (F2)
   * ======================================================= */

  function textoFin(a) {
    return a.estado === "Atrasado" ? "atrasado desde el " + fechaCorta(a.fin) : "vence el " + fechaCorta(a.fin);
  }

  P.estado = function (args) {
    var activos = alquileresActivos();
    return pensar("Consultando tus alquileres…").then(function () {
      var el;
      if (!activos.length) {
        el = mensajeBot("<p>No encuentro alquileres activos a tu nombre.</p><p>¿Quieres solicitar uno?</p>");
        completarTarea();
        mostrarOpciones([
          { texto: "Solicitar un alquiler", variante: "primaria", alias: ["si", "sí", "quiero"], accion: function () { return entrar("solicitar", "menú"); } },
          { texto: "Ver mis documentos", accion: function () { return entrar("documentos", "menú"); } },
          opcionMenu()
        ], el);
        return;
      }
      if (activos.length === 1) return reemplazar("estadoDetalle", { id: activos[0].id, sinPensar: true });

      // Heurística #6: se muestran sus alquileres; no se le pide un número de contrato.
      var pregunta = args.camino === "atajo" && activos.length === 2
        ? "¿Te refieres al alquiler " + delEquipo(activos[0].corto) + " o al " + delEquipo(activos[1].corto) + "?"
        : "Tienes " + activos.length + " alquileres activos. ¿Cuál quieres ver?";
      el = mensajeBot("<p>" + esc(pregunta) + "</p>");
      mostrarOpciones(activos.map(function (a) {
        return {
          texto: capital(a.corto) + " · " + textoFin(a), alias: a.clave,
          accion: function () { return ir("estadoDetalle", { id: a.id }); }
        };
      }).concat([opcionMenu()]), el);
    });
  };

  P.estadoDetalle = function (args) {
    var a = buscarAlquiler(args.id);
    estado.contexto.alquiler = a.id;
    var antes = args.sinPensar ? Promise.resolve() : pensar("Consultando tu alquiler…");
    return antes.then(function () {
      var atrasado = a.estado === "Atrasado";
      var el = mensajeBot(
        '<p class="dato-clave">' + esc(a.equipo) + "</p>" +
        '<p class="fila-estado">' + insignia(a.estado) + '<span class="id">' + esc(a.id) + "</span></p>" +
        "<p>" + (atrasado ? "Debías devolverlo el " : "Fecha de devolución: ") + "<strong>" + fecha(a.fin) + "</strong> (" + relativo(a.fin) + ").</p>" +
        (atrasado ? "<p>Comunícate con la empresa para coordinar la devolución.</p>" : "")
      );
      completarTarea();
      var ops = [];
      if (atrasado) ops.push({ texto: "Hablar con alguien", icono: "telefono", variante: "primaria", accion: function () { return ir("contacto", {}); } });
      ops.push({ texto: "Ver pagos", accion: function () { return entrar("pagos", "menú"); } });
      ops.push({ texto: "Ver detalle", accion: function () { return ir("estadoMas", { id: a.id }); } });
      ops.push(opcionMenu());
      mostrarOpciones(ops, el);
    });
  };

  // Divulgación progresiva (Heurística #8): lo secundario, solo si lo pide.
  P.estadoMas = function (args) {
    var a = buscarAlquiler(args.id);
    var el = mensajeBot(
      '<p class="dato-clave">' + esc(a.equipo) + "</p>" +
      ficha([
        ["Alquiler", '<span class="id">' + esc(a.id) + "</span>"],
        ["Contrato", '<span class="id">' + esc(a.contrato) + "</span>"],
        ["Obra", esc(a.obra)],
        ["Inicio", fecha(a.inicio)],
        ["Devolución", fecha(a.fin)]
      ])
    );
    mostrarOpciones([
      { texto: "Ver el contrato", accion: function () { estado.flujo = null; iniciarTarea("Consultar documento", "menú"); return ir("docDetalle", { tipo: "contratos", id: a.contrato }); } },
      opcionMenu()
    ], el);
  };

  function ficha(filas) {
    return '<dl class="ficha">' + filas.map(function (f) {
      return '<div class="ficha__fila"><dt>' + f[0] + "</dt><dd>" + f[1] + "</dd></div>";
    }).join("") + "</dl>";
  }

  /* =========================================================
   * Ruta informativa principal: pagos y vencimientos (F3)
   * ======================================================= */

  P.pagos = function () {
    return pensar("Buscando tus pagos…").then(function () {
      var lista = estado.cliente.pagos
        .filter(function (p) { return p.estado !== "Pagado"; })
        .sort(function (a, b) { return a.vence - b.vence; });
      var porPagar = lista.filter(function (p) { return p.estado !== "En validación"; });
      var el;

      if (!lista.length) {
        el = mensajeBot('<p class="fila-estado">' + insignia("Al día") + "</p><p>No tienes pagos pendientes.</p>");
        completarTarea();
        mostrarOpciones([
          { texto: "Ver mis facturas", accion: function () { return entrar("documentos", "menú", { tipo: "facturas" }); } },
          opcionMenu()
        ], el);
        return;
      }

      var total = porPagar.reduce(function (s, p) { return s + p.monto; }, 0);
      var encabezado = porPagar.length
        ? "<p>" + (porPagar.length === 1 ? "Tienes 1 pago pendiente" : "Tienes " + porPagar.length + " pagos pendientes") +
          ' por <strong class="monto">' + dinero(total) + "</strong>.</p>"
        : "<p>No debes nada por ahora. Tu comprobante está en revisión.</p>";

      el = mensajeBot(encabezado + '<ul class="lista">' + lista.map(function (p) {
        var detalle = p.estado === "En validación" ? "Comprobante recibido"
          : (p.estado === "Vencido" ? "Venció el " : "Vence el ") + fechaCorta(p.vence) + " (" + relativo(p.vence) + ")";
        return '<li><div class="lista__fila"><span class="lista__titulo">' + esc(capital(cortoDePago(p))) + " · " + esc(p.concepto.toLowerCase()) +
          '</span><strong class="monto">' + dinero(p.monto) + '</strong></div><div class="lista__fila">' + insignia(p.estado) +
          '<span class="nota">' + detalle + "</span></div></li>";
      }).join("") + "</ul>");
      completarTarea();

      var ops = [];
      if (porPagar.length) ops.push({ texto: "Enviar comprobante", variante: "primaria", accion: function () { return entrar("comprobante", "menú"); } });
      ops.push({ texto: "Avisos de vencimiento", icono: "campana", accion: function () { return ir("avisos", {}); } });
      ops.push(opcionMenu());
      mostrarOpciones(ops, el);
    });
  };

  /* Avisos (transversal): el usuario decide (Regla 7). */
  P.avisos = function () {
    var p = A.obtenerPreferencias();
    var texto = p.avisos === "activos" ? "activos"
      : p.avisos === "pausados" ? "pausados hasta el " + fechaCorta(new Date(p.avisosPausaHasta))
      : "desactivados";
    var el = mensajeBot(
      "<p>Tus avisos de vencimiento están <strong>" + texto + "</strong>.</p>" +
      '<p class="nota">Te avisamos al entrar cuando un pago o una devolución vence en 7 días o menos.</p>'
    );
    function cambiar(valor, hasta, confirmacion) {
      return function () {
        A.guardarPreferencia("avisos", valor);
        A.guardarPreferencia("avisosPausaHasta", hasta);
        var r = mensajeBot("<p>Listo. " + confirmacion + "</p>");
        mostrarOpciones([opcionMenu()], r);
      };
    }
    var ops = p.avisos === "activos"
      ? [
        { texto: "Pausar 7 días", accion: cambiar("pausados", Date.now() + 7 * 86400000, "Pausé tus avisos por 7 días.") },
        { texto: "Desactivar", accion: cambiar("desactivados", null, "Desactivé tus avisos. Puedes activarlos cuando quieras.") }
      ]
      : [{ texto: "Activar avisos", variante: "primaria", alias: ["activar"], accion: cambiar("activos", null, "Activé tus avisos de vencimiento.") }];
    ops.push(opcionMenu());
    mostrarOpciones(ops, el);
  };

  /* =========================================================
   * Ruta de acción 1: enviar comprobante (F4)
   * ======================================================= */

  function pasoComprobante(cual) {
    var d = estado.flujo.datos;
    var total = d.auto ? 2 : 3;
    var n = { pago: 1, archivo: d.auto ? 1 : 2, confirmar: total }[cual];
    return '<p class="paso">Paso ' + n + " de " + total + "</p>";
  }

  P.compPago = function (args) {
    var porPagar = pagosPorPagar();
    var d = estado.flujo.datos;

    if (!porPagar.length) {
      var enValidacion = estado.cliente.pagos.some(function (p) { return p.estado === "En validación"; });
      return pensar("Buscando tus pagos…").then(function () {
        var el = mensajeBot(enValidacion
          ? "<p>Ya recibimos tu comprobante y está pendiente de validación. No tienes otros pagos por respaldar.</p>"
          : "<p>No tienes pagos pendientes, así que no hace falta enviar un comprobante.</p>");
        completarTarea();
        estado.flujo = null;
        mostrarOpciones([{ texto: "Ver mis pagos", accion: function () { return entrar("pagos", "menú"); } }, opcionMenu()], el);
      });
    }

    // Regla 2 + Heurística #6: si solo hay un pago, o el alquiler ya se eligió, no se pregunta.
    if (!args.mostrar) {
      var delContexto = porPagar.filter(function (p) { return p.alquiler === estado.contexto.alquiler; });
      var unico = porPagar.length === 1 ? porPagar[0] : (delContexto.length === 1 ? delContexto[0] : null);
      if (unico) {
        d.pago = unico.id;
        d.auto = true;
        return reemplazar("compArchivo", {});
      }
    }

    d.auto = false;
    return pensar("Buscando tus pagos…", 450).then(function () {
      var el = mensajeBot(pasoComprobante("pago") + "<p>¿De qué pago es el comprobante?</p>");
      mostrarOpciones(porPagar.map(function (p) {
        var a = buscarAlquiler(p.alquiler);
        return {
          texto: capital(cortoDePago(p)) + " · " + dinero(p.monto),
          descripcion: (p.estado === "Vencido" ? "Venció el " : "Vence el ") + fechaCorta(p.vence),
          alias: a ? a.clave : [],
          accion: function () { d.pago = p.id; return siguienteComprobante("compArchivo"); }
        };
      }).concat([opcionCancelar()]), el);
    });
  };
  P.compPago.flujo = "comprobante";

  function siguienteComprobante(id) {
    var d = estado.flujo.datos;
    if (d.revisando && d.archivo && id === "compArchivo") return ir("compConfirmar", {});
    return ir(id, {});
  }

  P.compArchivo = function () {
    var d = estado.flujo.datos;
    var p = buscarPago(d.pago);
    var el = mensajeBot(
      pasoComprobante("archivo") +
      "<p>Adjunta la foto o el PDF del comprobante del pago " + esc(delEquipo(cortoDePago(p))) + " (<span class=\"monto\">" + dinero(p.monto) + "</span>).</p>" +
      '<p class="nota">Imagen (JPG o PNG) o PDF de hasta 5 MB.</p>'
    );
    mostrarOpciones([
      { texto: "Elegir archivo", icono: "clip", variante: "primaria", sincrono: true, accion: function () { $archivo.click(); } },
      { texto: "Usar comprobante de ejemplo", alias: ["ejemplo"], accion: usarEjemplo },
      opcionCancelar()
    ], el, { pista: "Para seguir, adjunta el comprobante con «Elegir archivo»." });
  };
  P.compArchivo.flujo = "comprobante";

  var TIPOS_VALIDOS = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"];
  var MAXIMO = 5 * 1048576;

  function recibirArchivo(file) {
    var vigente = estado.vigente;
    desactivarOpciones();
    encolar(function () {
      mensajeUsuario(file.name, "clip");
      contarPaso();
      var extension = (file.name.split(".").pop() || "").toLowerCase();
      var tipoValido = TIPOS_VALIDOS.indexOf(file.type) !== -1 || ["jpg", "jpeg", "png", "webp", "heic", "pdf"].indexOf(extension) !== -1;
      var problema = null;
      if (!tipoValido) problema = "Ese archivo no es una imagen ni un PDF. Envíalo como imagen (JPG o PNG) o PDF.";
      else if (file.size === 0) problema = "El archivo está vacío. Prueba tomando la foto otra vez.";
      else if (file.size > MAXIMO) problema = "El archivo pesa " + tamano(file.size) + " y el máximo es 5 MB. Prueba con una captura de pantalla del comprobante.";

      return pensar("Revisando el archivo…", 450).then(function () {
        if (problema) {
          if (estado.tarea) estado.tarea.errores++;
          var el = mensajeBot("<p>" + esc(problema) + "</p>");
          if (vigente) mostrarOpciones(vigente.lista, el, { pista: vigente.pista });
          else P.compArchivo();
          return;
        }
        var url = null;
        if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
          url = URL.createObjectURL(file);
          estado.urls.push(url);
        }
        estado.flujo.datos.archivo = { nombre: file.name, tamano: file.size, url: url };
        return ir("compConfirmar", {});
      });
    });
  }

  function usarEjemplo() {
    estado.flujo.datos.archivo = { nombre: "comprobante-transferencia.pdf", tamano: 184320, url: null };
    return ir("compConfirmar", {});
  }

  P.compConfirmar = function () {
    var d = estado.flujo.datos;
    d.revisando = true;
    var p = buscarPago(d.pago);
    var archivo = d.archivo;
    // Regla 7: nada se envía sin un resumen y una confirmación.
    var el = mensajeBot(
      pasoComprobante("confirmar") +
      "<p>Vas a enviar el comprobante del pago " + esc(delEquipo(cortoDePago(p))) + ". ¿Lo envío?</p>" +
      ficha([
        ["Pago", esc(p.concepto) + ' · <span class="id">' + esc(p.id) + "</span>"],
        ["Monto", '<strong class="monto">' + dinero(p.monto) + "</strong>"],
        ["Archivo", (archivo.url ? '<img class="miniatura" src="' + archivo.url + '" alt="Vista previa del comprobante">' : icono("archivo")) +
          '<span class="archivo-nombre">' + esc(archivo.nombre) + " (" + tamano(archivo.tamano) + ")</span>"]
      ])
    );
    mostrarOpciones([
      { texto: "Enviar", variante: "primaria", icono: "enviar", alias: ["si", "sí", "dale", "ok", "envialo", "enviar", "claro"], accion: enviarComprobante },
      { texto: "Cambiar", alias: ["corregir", "editar"], accion: function () { return ir("compCambiar", {}); } },
      opcionCancelar()
    ], el);
  };
  P.compConfirmar.flujo = "comprobante";

  P.compCambiar = function () {
    var el = mensajeBot("<p>¿Qué quieres cambiar?</p>");
    var ops = [{ texto: "El archivo", accion: function () { return ir("compArchivo", {}); } }];
    if (pagosPorPagar().length > 1) ops.push({ texto: "El pago", accion: function () { return ir("compPago", { mostrar: true }); } });
    ops.push({ texto: "Nada, volver al resumen", accion: volver });
    mostrarOpciones(ops, el);
  };
  P.compCambiar.flujo = "comprobante";

  function enviarComprobante() {
    var d = estado.flujo.datos;
    var p = buscarPago(d.pago);
    return progreso("Enviando comprobante…", 1200).then(function () {
      p.estado = "En validación";
      estado.contadores.acuse++;
      var el = mensajeBot(
        "<p>Recibimos tu comprobante.</p>" +
        '<p class="fila-estado">Estado: ' + insignia("Pendiente de validación") + "</p>" +
        "<p>La empresa lo revisará y te avisaremos el resultado.</p>" +
        '<p class="nota">Acuse <span class="id">CMP-' + estado.contadores.acuse + "</span> · hoy, " + hora(new Date()) + "</p>"
      );
      completarTarea();
      estado.flujo = null;
      estado.pila = [{ id: "menu", args: {} }];
      mostrarOpciones([
        { texto: "Ver mis pagos", accion: function () { return entrar("pagos", "menú"); } },
        opcionMenu()
      ], el);
    });
  }

  /* =========================================================
   * Ruta de acción 2: solicitar un alquiler (F1)
   * ======================================================= */

  function siguienteSolicitud(id) {
    if (estado.flujo.datos.revisando) return ir("solConfirmar", {});
    return ir(id, {});
  }

  P.solCategoria = function () {
    var el = mensajeBot('<p class="paso">Paso 1 de 3</p><p>¿Qué tipo de equipo necesitas?</p>');
    mostrarOpciones(D.categorias.map(function (c) {
      return { texto: c.nombre, accion: function () { return ir("solEquipo", { cat: c.id }); } };
    }).concat([opcionCancelar()]), el);
  };
  P.solCategoria.flujo = "solicitud";

  function estadoEquipo(e) {
    if (e.estado === "Disponible") return insignia("Disponible");
    var desde = e.disponibleDesde ? " hasta el " + fechaCorta(e.disponibleDesde) : "";
    return insignia(e.estado, (e.estado === "Alquilado" ? "Alquilado" : "En mantenimiento") + desde);
  }

  P.solEquipo = function (args) {
    var cat = buscarCategoria(args.cat);
    return pensar("Revisando el catálogo…", 450).then(function () {
      var disponibles = cat.equipos.filter(function (e) { return e.estado === "Disponible"; });
      var el = mensajeBot(
        '<p class="paso">Paso 1 de 3</p><p>Equipos de ' + esc(cat.nombre.toLowerCase()) + ":</p>" +
        '<ul class="lista">' + cat.equipos.map(function (e) {
          return '<li><div class="lista__fila"><span class="lista__titulo">' + esc(e.nombre) + '</span><span class="monto">' + dinero(e.tarifa) +
            '<span class="nota"> /día</span></span></div><div class="lista__fila">' + estadoEquipo(e) + "</div></li>";
        }).join("") + "</ul>"
      );
      mostrarOpciones(disponibles.map(function (e) {
        return { texto: e.nombre, alias: e.clave, accion: function () { return elegirEquipo(e); } };
      }).concat([opcionCancelar()]), el);
    });
  };
  P.solEquipo.flujo = "solicitud";

  function elegirEquipo(e) {
    if (e.estado !== "Disponible") {
      var motivo = e.estado === "Alquilado" ? "está alquilado" : "está en mantenimiento";
      var el = mensajeBot(
        "<p>" + esc(e.nombre) + " " + motivo + (e.disponibleDesde ? " hasta el " + fechaCorta(e.disponibleDesde) : "") + ".</p>" +
        "<p>¿Quieres ver otros equipos de la misma categoría?</p>"
      );
      mostrarOpciones([
        { texto: "Ver otros equipos", variante: "primaria", alias: ["si", "sí"], accion: function () { return ir("solEquipo", { cat: e.categoria }); } },
        opcionCancelar()
      ], el);
      return;
    }
    estado.flujo.datos.equipo = e.id;
    return siguienteSolicitud("solInicio");
  }

  function leerFecha(texto) {
    var m = String(texto).trim().match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/);
    if (!m) return null;
    var hoy = D.dia(0);
    var anio = m[3] ? parseInt(m[3], 10) : hoy.getFullYear();
    if (anio < 100) anio += 2000;
    var f = new Date(anio, parseInt(m[2], 10) - 1, parseInt(m[1], 10));
    if (f.getDate() !== parseInt(m[1], 10)) return "invalida";
    if (!m[3] && f < hoy) f.setFullYear(anio + 1); // "05/01" en diciembre = el próximo año
    return f;
  }

  function fijarInicio(f) {
    var hoy = D.dia(0);
    var limite = D.dia(90);
    if (f === "invalida" || f < hoy || f > limite) {
      var el = mensajeBot("<p>Esa fecha no sirve. Elige una entre hoy y el " + fecha(limite) + ".</p>");
      if (estado.tarea) estado.tarea.errores++;
      mostrarOpciones(opcionesInicio(), el, { captura: capturaFecha });
      return;
    }
    estado.flujo.datos.inicio = f;
    return siguienteSolicitud("solDuracion");
  }

  function capturaFecha(texto) {
    var f = leerFecha(texto);
    if (!f) return false;
    return fijarInicio(f) || true;
  }

  function opcionesInicio() {
    return [
      { texto: "Hoy", accion: function () { return fijarInicio(D.dia(0)); } },
      { texto: "Mañana", accion: function () { return fijarInicio(D.dia(1)); } },
      { texto: "Otra fecha", alias: ["otro dia", "otra"], accion: function () { return ir("solFecha", {}); } },
      opcionCancelar()
    ];
  }

  P.solInicio = function () {
    var e = buscarEquipo(estado.flujo.datos.equipo);
    var el = mensajeBot(
      '<p class="paso">Paso 2 de 3</p><p>' + esc(e.nombre) + ". ¿Desde cuándo lo necesitas?</p>" +
      '<p class="nota">También puedes escribir la fecha, por ejemplo «15/12».</p>'
    );
    mostrarOpciones(opcionesInicio(), el, { captura: capturaFecha });
  };
  P.solInicio.flujo = "solicitud";

  P.solFecha = function () {
    var id = "fecha-" + Date.now();
    var el = mensajeBot(
      '<p class="paso">Paso 2 de 3</p>' +
      '<label class="campo" for="' + id + '"><span class="campo__etiqueta">Fecha de inicio</span>' +
      '<input class="campo__control" type="date" id="' + id + '" min="' + iso(D.dia(0)) + '" max="' + iso(D.dia(90)) + '" value="' + iso(D.dia(2)) + '"></label>'
    );
    var input = el.querySelector("input");
    mostrarOpciones([
      {
        texto: "Usar esta fecha", variante: "primaria",
        accion: function () {
          var v = input.value.split("-");
          return fijarInicio(v.length === 3 ? new Date(+v[0], +v[1] - 1, +v[2]) : "invalida");
        }
      },
      opcionCancelar()
    ], el, { captura: capturaFecha, pista: "Elige la fecha en el calendario o escríbela, por ejemplo «15/12»." });
  };
  P.solFecha.flujo = "solicitud";

  function iso(d) { return d.getFullYear() + "-" + dos(d.getMonth() + 1) + "-" + dos(d.getDate()); }

  P.solDuracion = function () {
    var el = mensajeBot('<p class="paso">Paso 3 de 3</p><p>¿Por cuánto tiempo?</p>');
    function dur(texto, dias, alias) {
      return { texto: texto, alias: alias, accion: function () { estado.flujo.datos.dias = dias; return ir("solConfirmar", {}); } };
    }
    mostrarOpciones([
      dur("1 día", 1, ["un dia", "1 dia"]),
      dur("3 días", 3, ["tres dias", "3 dias"]),
      dur("1 semana", 7, ["una semana"]),
      dur("2 semanas", 14, ["dos semanas", "quincena"]),
      opcionCancelar()
    ], el);
  };
  P.solDuracion.flujo = "solicitud";

  function textoDias(n) { return n === 7 ? "1 semana" : n === 14 ? "2 semanas" : n + (n === 1 ? " día" : " días"); }

  P.solConfirmar = function () {
    var d = estado.flujo.datos;
    d.revisando = true;
    var e = buscarEquipo(d.equipo);
    var fin = new Date(d.inicio);
    fin.setDate(fin.getDate() + d.dias);
    d.fin = fin;
    var el = mensajeBot(
      "<p>Revisa tu solicitud. ¿La envío?</p>" +
      ficha([
        ["Equipo", esc(e.nombre)],
        ["Desde", fecha(d.inicio) + " (" + relativo(d.inicio) + ")"],
        ["Devolución", fecha(fin)],
        ["Duración", textoDias(d.dias)],
        ["Estimado", '<strong class="monto">' + dinero(e.tarifa * d.dias) + "</strong>"]
      ]) +
      '<p class="nota">El precio final y la disponibilidad los confirma la empresa.</p>'
    );
    mostrarOpciones([
      { texto: "Enviar", variante: "primaria", icono: "enviar", alias: ["si", "sí", "dale", "ok", "enviala", "enviar", "claro"], accion: enviarSolicitud },
      { texto: "Cambiar", alias: ["corregir", "editar"], accion: function () { return ir("solCambiar", {}); } },
      opcionCancelar()
    ], el);
  };
  P.solConfirmar.flujo = "solicitud";

  P.solCambiar = function () {
    var el = mensajeBot("<p>¿Qué quieres cambiar?</p>");
    mostrarOpciones([
      { texto: "El equipo", accion: function () { return ir("solCategoria", {}); } },
      { texto: "La fecha", accion: function () { return ir("solInicio", {}); } },
      { texto: "La duración", accion: function () { return ir("solDuracion", {}); } },
      { texto: "Nada, volver al resumen", accion: volver }
    ], el);
  };
  P.solCambiar.flujo = "solicitud";

  function enviarSolicitud() {
    var d = estado.flujo.datos;
    var e = buscarEquipo(d.equipo);
    return progreso("Enviando solicitud…", 1200).then(function () {
      estado.contadores.solicitud++;
      var id = "SOL-" + estado.contadores.solicitud;
      estado.cliente.documentos.reservas.push({ id: id, titulo: e.nombre, desde: d.inicio, hasta: d.fin, estado: "Pendiente de aprobación" });
      var el = mensajeBot(
        '<p>Recibimos tu solicitud <span class="id">' + id + "</span>.</p>" +
        '<p class="fila-estado">Estado: ' + insignia("Pendiente de aprobación") + "</p>" +
        "<p>La empresa confirmará la disponibilidad y el precio, y te avisaremos.</p>"
      );
      completarTarea();
      estado.flujo = null;
      estado.pila = [{ id: "menu", args: {} }];
      mostrarOpciones([
        { texto: "Ver mis reservas", accion: function () { return entrar("documentos", "menú", { tipo: "reservas" }); } },
        opcionMenu()
      ], el);
    });
  }

  /* =========================================================
   * Ruta informativa: documentos (F5)
   * ======================================================= */

  var TIPOS_DOC = {
    contratos: { nombre: "contratos", singular: "contrato", vacio: "No tienes contratos registrados." },
    reservas: { nombre: "reservas", singular: "reserva", vacio: "No tienes reservas registradas." },
    facturas: { nombre: "facturas", singular: "factura", vacio: "No tienes facturas registradas." }
  };

  P.documentos = function () {
    var el = mensajeBot("<p>¿Qué documento buscas?</p>");
    mostrarOpciones([
      { texto: "Contratos", accion: function () { return ir("docLista", { tipo: "contratos" }); } },
      { texto: "Reservas", accion: function () { return ir("docLista", { tipo: "reservas" }); } },
      { texto: "Facturas", accion: function () { return ir("docLista", { tipo: "facturas" }); } },
      opcionMenu()
    ], el);
  };

  P.docLista = function (args) {
    var t = TIPOS_DOC[args.tipo];
    var lista = estado.cliente.documentos[args.tipo];
    return pensar("Buscando tus " + t.nombre + "…", 450).then(function () {
      var el;
      if (!lista.length) {
        el = mensajeBot("<p>" + t.vacio + "</p>");
        completarTarea();
        var ops = [{ texto: "Otros documentos", accion: function () { return ir("documentos", {}); } }];
        if (args.tipo === "reservas") ops.unshift({ texto: "Solicitar un alquiler", variante: "primaria", accion: function () { return entrar("solicitar", "menú"); } });
        ops.push(opcionMenu());
        mostrarOpciones(ops, el);
        return;
      }
      if (lista.length === 1) return reemplazar("docDetalle", { tipo: args.tipo, id: lista[0].id });
      el = mensajeBot("<p>Tienes " + lista.length + " " + t.nombre + ". ¿Cuál quieres ver?</p>");
      mostrarOpciones(lista.slice(0, 4).map(function (doc) {
        return {
          texto: doc.titulo, descripcion: doc.id + " · " + (doc.estado === "En validación" ? "Pendiente de validación" : doc.estado),
          accion: function () { return ir("docDetalle", { tipo: args.tipo, id: doc.id }); }
        };
      }).concat([opcionMenu()]), el);
    });
  };

  P.docDetalle = function (args) {
    var doc = estado.cliente.documentos[args.tipo].filter(function (x) { return x.id === args.id; })[0];
    var filas = [["Número", '<span class="id">' + esc(doc.id) + "</span>"]];
    if (args.tipo === "contratos") {
      filas.push(["Alquiler", '<span class="id">' + esc(doc.alquiler) + "</span>"]);
      filas.push(["Vigencia", fecha(doc.desde) + " al " + fecha(doc.hasta)]);
      filas.push(["Monto total", '<strong class="monto">' + dinero(doc.monto) + "</strong>"]);
    } else if (args.tipo === "reservas") {
      filas.push(["Desde", fecha(doc.desde)]);
      filas.push(["Hasta", fecha(doc.hasta)]);
    } else {
      filas.push(["Fecha", fecha(doc.fecha)]);
      filas.push(["Monto", '<strong class="monto">' + dinero(doc.monto) + "</strong>"]);
    }
    var el = mensajeBot(
      '<p class="dato-clave">' + esc(doc.titulo) + "</p>" +
      '<p class="fila-estado">' + insignia(doc.estado) + "</p>" + ficha(filas)
    );
    completarTarea();
    mostrarOpciones([
      { texto: "Otros documentos", accion: function () { return ir("documentos", {}); } },
      opcionMenu()
    ], el);
  };

  /* =========================================================
   * Ayuda y contacto con una persona
   * ======================================================= */

  P.contacto = function () {
    var e = D.empresa;
    var alq = estado.contexto.alquiler;
    var el = mensajeBot(
      "<p>Puedes hablar con una persona de <strong>" + esc(e.nombre) + "</strong>:</p>" +
      ficha([
        ["Teléfono", '<a href="tel:+18095550142">' + esc(e.telefono) + "</a>"],
        ["WhatsApp", esc(e.whatsapp)],
        ["Horario", esc(e.horario)]
      ]) +
      (alq ? '<p class="nota">Ten a mano el número de tu alquiler: <span class="id">' + esc(alq) + "</span>.</p>" : "")
    );
    var ops = [];
    if (estado.pila.length > 2) ops.push({ texto: "Seguir donde iba", accion: volver });
    ops.push(opcionMenu());
    mostrarOpciones(ops, el);
  };

  P.ayuda = function () {
    var el = mensajeBot(
      "<p>Puedo ayudarte con tus alquileres, pagos y comprobantes. Escribe:</p>" +
      '<ul class="lista-simple">' +
      "<li><kbd>pagos</kbd> para ver cuánto debes y cuándo vence.</li>" +
      "<li><kbd>estado</kbd> para ver tus alquileres.</li>" +
      "<li><kbd>comprobante</kbd> para enviar el de una transferencia.</li>" +
      "<li><kbd>alquilar</kbd> o el nombre de un equipo para pedirlo.</li></ul>" +
      "<p>En cualquier momento: <kbd>menú</kbd>, <kbd>atrás</kbd> o <kbd>cancelar</kbd>.</p>"
    );
    var ops = [{ texto: "Ver el menú", accion: irMenu }, { texto: "Hablar con alguien", icono: "telefono", accion: function () { return ir("contacto", {}); } }];
    if (estado.flujo) ops.unshift({ texto: "Seguir donde iba", variante: "primaria", accion: volver });
    mostrarOpciones(ops, el);
  };

  /* =========================================================
   * Reinicio, tema y eventos
   * ======================================================= */

  function reiniciar() {
    if (estado) {
      cerrarTarea("abandonada");
      estado.urls.forEach(function (u) { URL.revokeObjectURL(u); });
    }
    $mensajes.innerHTML = "";
    estado = estadoInicial();
    return P.inicio();
  }

  var ORDEN_TEMA = ["sistema", "claro", "oscuro"];
  var NOMBRE_TEMA = { sistema: "Sistema", claro: "Claro", oscuro: "Oscuro" };
  var oscuroSistema = window.matchMedia("(prefers-color-scheme: dark)");

  function aplicarTema() {
    var pref = A.obtenerPreferencias().tema;
    var oscuro = pref === "oscuro" || (pref === "sistema" && oscuroSistema.matches);
    document.documentElement.setAttribute("data-tema", oscuro ? "oscuro" : "claro");
    document.querySelector('meta[name="theme-color"]').setAttribute("content", oscuro ? "#0A0D10" : "#141A21");
    $btnTema.querySelector(".btn-cabecera__texto").textContent = NOMBRE_TEMA[pref];
    $btnTema.setAttribute("aria-label", "Tema: " + NOMBRE_TEMA[pref] + ". Cambiar tema");
    $btnTema.setAttribute("data-tema-pref", pref);
  }

  $btnTema.addEventListener("click", function () {
    var actual = A.obtenerPreferencias().tema;
    A.guardarPreferencia("tema", ORDEN_TEMA[(ORDEN_TEMA.indexOf(actual) + 1) % ORDEN_TEMA.length]);
    aplicarTema();
  });
  if (oscuroSistema.addEventListener) oscuroSistema.addEventListener("change", aplicarTema);

  $btnReiniciar.addEventListener("click", function () {
    desactivarOpciones();
    encolar(reiniciar);
  });

  $formulario.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var texto = $entrada.value;
    $entrada.value = "";
    procesarTexto(texto);
  });

  // Accesos rápidos persistentes (Regla 2 y Regla 7).
  Array.prototype.forEach.call($rapidos.querySelectorAll("button"), function (b) {
    b.addEventListener("click", function () {
      var accion = b.getAttribute("data-accion");
      desactivarOpciones();
      estado.enfocarOpciones = false;
      encolar(function () {
        mensajeUsuario(b.textContent.trim());
        contarPaso();
        estado.fallos = 0;
        if (accion === "menu" || accion === "atras") return control(accion);
        return entrar(accion, "atajo");
      });
    });
  });

  $archivo.addEventListener("change", function () {
    var file = $archivo.files && $archivo.files[0];
    $archivo.value = "";
    if (file && estado.flujo && estado.flujo.tipo === "comprobante") recibirArchivo(file);
  });

  window.addEventListener("pagehide", function () { if (estado) cerrarTarea("abandonada"); });

  aplicarTema();
  encolar(reiniciar);
})();
