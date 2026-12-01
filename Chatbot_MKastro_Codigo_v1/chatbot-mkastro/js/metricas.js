/* Página de métricas para el test con usuarios (Integrante 3). */
(function () {
  "use strict";

  var A = window.MK.almacen;
  var PERFILES = { A: "A · 2 alquileres", B: "B · 1 alquiler atrasado", C: "C · sin alquileres" };

  function segundos(ms) { return (ms / 1000).toFixed(1).replace(".", ",") + " s"; }
  function porcentaje(n) { return Math.round(n) + " %"; }
  function celda(texto, num) {
    var td = document.createElement("td");
    if (num) td.className = "num";
    td.textContent = texto;
    return td;
  }
  function fila(celdas) {
    var tr = document.createElement("tr");
    celdas.forEach(function (c) { tr.appendChild(c); });
    return tr;
  }
  function vacia(tbody, columnas, texto) {
    var td = document.createElement("td");
    td.colSpan = columnas;
    td.className = "vacia";
    td.textContent = texto;
    tbody.appendChild(fila([td]));
  }

  function resumir(lista) {
    var completadas = lista.filter(function (r) { return r.resultado === "completada"; });
    var promedio = function (campo) {
      return completadas.length ? completadas.reduce(function (s, r) { return s + r[campo]; }, 0) / completadas.length : null;
    };
    return {
      intentos: lista.length,
      completadas: completadas.length,
      tasa: lista.length ? completadas.length / lista.length * 100 : 0,
      tiempo: promedio("duracionMs"),
      pasos: promedio("pasos"),
      atajo: lista.filter(function (r) { return r.camino === "atajo"; }).length
    };
  }

  function filaResumen(nombre, s, encabezado) {
    var th = document.createElement(encabezado ? "th" : "td");
    if (encabezado) th.scope = "row";
    th.textContent = nombre;
    return fila([
      th,
      celda(s.intentos, true),
      celda(s.completadas, true),
      celda(porcentaje(s.tasa), true),
      celda(s.tiempo == null ? "—" : segundos(s.tiempo), true),
      celda(s.pasos == null ? "—" : s.pasos.toFixed(1).replace(".", ","), true),
      celda(s.atajo, true)
    ]);
  }

  function pintar() {
    var datos = A.obtenerMetricas();
    var cuerpoResumen = document.getElementById("cuerpo-resumen");
    var pieResumen = document.getElementById("pie-resumen");
    var cuerpoDetalle = document.getElementById("cuerpo-detalle");
    cuerpoResumen.innerHTML = "";
    pieResumen.innerHTML = "";
    cuerpoDetalle.innerHTML = "";

    if (!datos.length) {
      vacia(cuerpoResumen, 7, "Todavía no hay tareas registradas. Usa el chatbot y vuelve a esta página.");
      vacia(cuerpoDetalle, 8, "Sin registros.");
      return;
    }

    var porTarea = {};
    datos.forEach(function (r) { (porTarea[r.tarea] = porTarea[r.tarea] || []).push(r); });
    Object.keys(porTarea).sort().forEach(function (t) {
      cuerpoResumen.appendChild(filaResumen(t, resumir(porTarea[t]), true));
    });
    pieResumen.appendChild(filaResumen("Total", resumir(datos), true));

    datos.slice().reverse().forEach(function (r) {
      cuerpoDetalle.appendChild(fila([
        celda("Sesión " + r.sesion),
        celda(PERFILES[r.perfil] || r.perfil),
        celda(r.tarea),
        celda(r.camino === "atajo" ? "Atajo" : "Menú"),
        celda(r.resultado.charAt(0).toUpperCase() + r.resultado.slice(1)),
        celda(segundos(r.duracionMs), true),
        celda(r.pasos, true),
        celda(r.errores, true)
      ]));
    });
  }

  document.getElementById("btn-csv").addEventListener("click", function () {
    // BOM para que Excel abra bien las tildes.
    var blob = new Blob(["﻿" + A.metricasCSV()], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "metricas-chatbot-mkastro.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  // Borrado en dos pasos, sin ventanas emergentes del navegador.
  var btnBorrar = document.getElementById("btn-borrar");
  var estadoBorrar = document.getElementById("estado-borrar");
  var confirmando = false;
  btnBorrar.addEventListener("click", function () {
    if (!confirmando) {
      confirmando = true;
      btnBorrar.textContent = "Sí, borrar todo";
      estadoBorrar.textContent = "Se borrarán todas las métricas de este navegador. Pulsa otra vez para confirmar.";
      return;
    }
    A.borrarMetricas();
    confirmando = false;
    btnBorrar.textContent = "Borrar métricas";
    estadoBorrar.textContent = "Métricas borradas.";
    pintar();
  });

  window.addEventListener("storage", pintar);
  pintar();
})();
