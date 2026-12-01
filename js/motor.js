/*
 * Motor de comprensión del chatbot MKastro.
 *
 * Reconoce la intención del cliente a partir de palabras clave (Tabla 7 del
 * análisis), acepta textos sin tildes, en mayúsculas y con errores de una
 * letra, y detecta cuándo un mensaje es ambiguo para pedir precisión en vez
 * de adivinar.
 */
(function () {
  "use strict";

  function normalizar(texto) {
    return String(texto || "")
      .toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9ñ\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Distancia de edición que cuenta como un solo error dos letras intercambiadas ("pagso").
  function distancia(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    var m = [], i, j;
    for (i = 0; i <= a.length; i++) { m[i] = [i]; }
    for (j = 0; j <= b.length; j++) { m[0][j] = j; }
    for (i = 1; i <= a.length; i++) {
      for (j = 1; j <= b.length; j++) {
        var costo = a[i - 1] === b[j - 1] ? 0 : 1;
        m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + costo);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          m[i][j] = Math.min(m[i][j], m[i - 2][j - 2] + 1);
        }
      }
    }
    return m[a.length][b.length];
  }

  /*
   * Comandos de control (Regla 7). Se revisan primero y solo cuando el mensaje
   * es corto, para que "volver a pedir la mezcladora" no se tome como "Atrás".
   */
  var CONTROL = {
    menu: ["menu", "menú", "inicio", "principal", "opciones", "ver opciones"],
    atras: ["atras", "volver", "regresar", "anterior"],
    cancelar: ["cancelar", "cancela", "no quiero", "olvidalo", "dejalo"],
    reiniciar: ["reiniciar", "empezar de nuevo", "reinicio", "borrar todo", "comenzar de nuevo"]
  };

  // [frase, peso]. Las frases de varias palabras pesan más que las sueltas.
  var INTENCIONES = {
    estado: [["estado", 3], ["mi alquiler", 3], ["mis alquileres", 3], ["que tengo alquilado", 4], ["tengo alquilado", 3],
      ["alquilado", 2], ["devolver", 2], ["devuelvo", 2], ["devolucion", 2], ["cuando devuelvo", 4], ["como va", 2], ["entrega", 1]],
    pagos: [["pagos", 3], ["pago", 2], ["cuanto debo", 4], ["debo", 2], ["deuda", 2], ["cuando vence", 4], ["vence", 2],
      ["vencimiento", 3], ["vencimientos", 3], ["balance", 3], ["pendiente", 2], ["pendientes", 2], ["saldo", 3], ["cuota", 2], ["monto", 1]],
    comprobante: [["comprobante", 4], ["mandar el pago", 5], ["enviar el pago", 5], ["mandar pago", 5], ["ya pague", 5], ["ya hice el pago", 5],
      ["transferencia", 4], ["transferi", 4], ["recibo", 3], ["deposito", 3], ["deposite", 3], ["voucher", 3], ["captura", 2], ["foto del pago", 5]],
    solicitar: [["quiero alquilar", 5], ["alquilar", 3], ["necesito", 2], ["reservar", 3], ["disponible", 2], ["disponibles", 2],
      ["disponibilidad", 3], ["cotizar", 3], ["cotizacion", 3], ["equipos", 2], ["catalogo", 3], ["solicitar", 3], ["rentar", 3]],
    documentos: [["documentos", 3], ["documento", 3], ["papeles", 3], ["mis papeles", 4], ["contrato", 3], ["contratos", 3],
      ["factura", 3], ["facturas", 3], ["reserva", 3], ["reservas", 3]],
    avisos: [["avisos", 4], ["aviso", 4], ["notificaciones", 4], ["notificacion", 4], ["recordatorio", 4], ["recordatorios", 4], ["alertas", 3]],
    contacto: [["hablar con alguien", 6], ["hablar con una persona", 6], ["persona", 2], ["humano", 3], ["agente", 3], ["llamar", 3],
      ["telefono", 3], ["whatsapp", 3], ["contacto", 3], ["oficina", 2], ["encargado", 3]],
    ayuda: [["ayuda", 4], ["ayudame", 4], ["que puedes hacer", 5], ["como funciona", 5], ["help", 3], ["no se", 2]],
    saludo: [["hola", 2], ["buenas", 2], ["buenos dias", 3], ["buenas tardes", 3], ["buenas noches", 3], ["saludos", 2], ["klk", 2], ["que tal", 2]],
    gracias: [["gracias", 3], ["muchas gracias", 4], ["perfecto", 1], ["excelente", 1]],
    despedida: [["adios", 4], ["chao", 4], ["chau", 4], ["bye", 4], ["hasta luego", 5], ["hasta pronto", 5], ["nos vemos", 5],
      ["eso es todo", 5], ["nada mas", 4], ["no gracias", 5], ["ya termine", 5], ["me voy", 4], ["bendiciones", 3]]
  };

  // Intenciones que son "de cortesía": no compiten con una intención de tarea.
  var CORTESIA = { saludo: true, gracias: true, despedida: true };
  // Si hay varias ("gracias, adiós"), gana la que cierra la conversación.
  var PRIORIDAD_CORTESIA = ["despedida", "gracias", "saludo"];

  var DOCUMENTOS = {
    contratos: ["contrato", "contratos"],
    reservas: ["reserva", "reservas"],
    facturas: ["factura", "facturas"]
  };

  var vocabulario = (function () {
    var v = {};
    function agregar(frase) { normalizar(frase).split(" ").forEach(function (p) { v[p] = true; }); }
    Object.keys(INTENCIONES).forEach(function (k) { INTENCIONES[k].forEach(function (par) { agregar(par[0]); }); });
    Object.keys(CONTROL).forEach(function (k) { CONTROL[k].forEach(agregar); });
    return v;
  })();

  function contieneFrase(textoNorm, frase) {
    return (" " + textoNorm + " ").indexOf(" " + normalizar(frase) + " ") !== -1;
  }

  // Corrige errores de una letra en palabras largas que no existen en el vocabulario.
  function corregir(textoNorm) {
    var palabrasVocab = Object.keys(vocabulario).filter(function (p) { return p.length >= 5; });
    return textoNorm.split(" ").map(function (palabra) {
      if (palabra.length < 5 || vocabulario[palabra]) return palabra;
      for (var i = 0; i < palabrasVocab.length; i++) {
        if (distancia(palabra, palabrasVocab[i]) <= 1) return palabrasVocab[i];
      }
      return palabra;
    }).join(" ");
  }

  function detectarControl(textoNorm) {
    if (textoNorm.split(" ").length > 4) return null;
    // "volver al menú" debe ir al menú, no un paso atrás.
    var orden = ["reiniciar", "cancelar", "menu", "atras"];
    for (var i = 0; i < orden.length; i++) {
      var frases = CONTROL[orden[i]];
      for (var j = 0; j < frases.length; j++) {
        if (contieneFrase(textoNorm, frases[j])) return orden[i];
      }
    }
    return null;
  }

  function puntuar(textoNorm) {
    var puntos = {};
    Object.keys(INTENCIONES).forEach(function (intencion) {
      var total = 0;
      var usadas = [];
      // Las frases largas primero; una palabra ya contada dentro de una frase no suma otra vez.
      INTENCIONES[intencion].slice().sort(function (a, b) { return b[0].length - a[0].length; }).forEach(function (par) {
        var frase = normalizar(par[0]);
        if (!contieneFrase(textoNorm, frase)) return;
        var yaContada = usadas.some(function (u) { return contieneFrase(u, frase); });
        if (!yaContada) { total += par[1]; usadas.push(frase); }
      });
      if (total > 0) puntos[intencion] = total;
    });
    return puntos;
  }

  /*
   * Busca equipos mencionados en el texto (ej. "mezcladora").
   * `lista` es un arreglo de objetos con la propiedad `clave` (arreglo de palabras).
   */
  function buscarMencionados(textoNorm, lista) {
    var palabras = textoNorm.split(" ");
    return lista.filter(function (item) {
      return (item.clave || []).some(function (c) {
        var cn = normalizar(c);
        return palabras.some(function (p) {
          return p === cn || p === cn + "s" || (p.length >= 6 && distancia(p, cn) <= 1);
        });
      });
    });
  }

  function detectarDocumento(textoNorm) {
    var tipos = Object.keys(DOCUMENTOS).filter(function (tipo) {
      return DOCUMENTOS[tipo].some(function (p) { return contieneFrase(textoNorm, p); });
    });
    return tipos.length === 1 ? tipos[0] : null;
  }

  /*
   * Interpreta un mensaje libre.
   * Devuelve { tipo: "control", comando } | { tipo: "intencion", intencion, cortesia }
   *        | { tipo: "ambiguo", opciones: [intencion, intencion] } | { tipo: "desconocido" }
   * Siempre incluye `texto` (normalizado y corregido).
   */
  function interpretar(textoOriginal) {
    var texto = corregir(normalizar(textoOriginal));
    if (!texto) return { tipo: "vacio", texto: texto };

    var comando = detectarControl(texto);
    if (comando) return { tipo: "control", comando: comando, texto: texto };

    var puntos = puntuar(texto);
    var deTarea = Object.keys(puntos).filter(function (k) { return !CORTESIA[k]; })
      .sort(function (a, b) { return puntos[b] - puntos[a]; });
    var cortesia = PRIORIDAD_CORTESIA.filter(function (k) { return puntos[k]; })[0] || null;

    if (deTarea.length === 0) {
      if (cortesia) return { tipo: "intencion", intencion: cortesia, cortesia: null, texto: texto };
      return { tipo: "desconocido", texto: texto };
    }

    // "Ayuda" o "contacto" junto a una tarea concreta: gana la tarea.
    var genericas = { ayuda: true, contacto: true };
    var concretas = deTarea.filter(function (k) { return !genericas[k]; });
    var candidatas = concretas.length ? concretas : deTarea;

    if (candidatas.length > 1 && puntos[candidatas[0]] === puntos[candidatas[1]]) {
      return { tipo: "ambiguo", opciones: [candidatas[0], candidatas[1]], texto: texto };
    }
    return { tipo: "intencion", intencion: candidatas[0], cortesia: cortesia, texto: texto };
  }

  /*
   * Compara el texto con las opciones visibles (botones). Acepta el número de
   * la opción ("2"), su texto completo o una palabra distintiva, y alias como
   * "sí" para Enviar. Devuelve la opción o null.
   */
  function elegirOpcion(textoOriginal, opciones) {
    var texto = normalizar(textoOriginal);
    if (!texto || !opciones || !opciones.length) return null;

    if (/^\d$/.test(texto)) {
      var n = parseInt(texto, 10);
      return n >= 1 && n <= opciones.length ? opciones[n - 1] : null;
    }

    var exacta = opciones.filter(function (o) {
      return normalizar(o.texto) === texto || (o.alias || []).some(function (a) { return normalizar(a) === texto; });
    });
    if (exacta.length === 1) return exacta[0];

    var porAlias = opciones.filter(function (o) {
      return (o.alias || []).some(function (a) { return contieneFrase(texto, a); });
    });
    if (porAlias.length === 1) return porAlias[0];

    // Palabra distintiva: aparece en una sola opción.
    var palabras = texto.split(" ").filter(function (p) { return p.length >= 4; });
    var coincidencias = opciones.filter(function (o) {
      var etiqueta = normalizar(o.texto);
      return palabras.some(function (p) { return contieneFrase(etiqueta, p); });
    });
    return coincidencias.length === 1 ? coincidencias[0] : null;
  }

  window.MK = window.MK || {};
  window.MK.motor = {
    normalizar: normalizar,
    interpretar: interpretar,
    elegirOpcion: elegirOpcion,
    buscarMencionados: buscarMencionados,
    detectarDocumento: detectarDocumento
  };
})();
