/*
 * Datos simulados del chatbot MKastro.
 *
 * El prototipo no tiene servidor: estos datos representan lo que el sistema
 * MKastro ya conoce del cliente. Las personas son ficticias. Las fechas se
 * calculan a partir de hoy para que los vencimientos siempre tengan sentido
 * durante la demo y las pruebas.
 */
(function () {
  "use strict";

  function dia(desplazamiento) {
    var d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + desplazamiento);
    return d;
  }

  /* ---------- Catálogo de equipos (F1) ---------- */
  // estado del equipo: "Disponible" | "Alquilado" | "En mantenimiento"
  var categorias = [
    {
      id: "concreto", nombre: "Concreto y mezcla",
      equipos: [
        { id: "EQ-101", nombre: "Mezcladora de concreto (1 saco)", clave: ["mezcladora", "mezcla", "trompo"], tarifa: 1500, estado: "Disponible", unidades: 3 },
        { id: "EQ-102", nombre: "Vibrador de concreto", clave: ["vibrador"], tarifa: 900, estado: "Disponible", unidades: 2 },
        { id: "EQ-103", nombre: "Cortadora de piso", clave: ["cortadora"], tarifa: 2200, estado: "En mantenimiento", unidades: 0, disponibleDesde: 6 }
      ]
    },
    {
      id: "compactacion", nombre: "Compactación",
      equipos: [
        { id: "EQ-201", nombre: "Compactador de placa", clave: ["compactador", "compactadora", "placa"], tarifa: 1200, estado: "Disponible", unidades: 1 },
        { id: "EQ-202", nombre: "Apisonador (bailarina)", clave: ["apisonador", "bailarina", "canguro"], tarifa: 1600, estado: "Alquilado", unidades: 0, disponibleDesde: 3 }
      ]
    },
    {
      id: "altura", nombre: "Andamios y altura",
      equipos: [
        { id: "EQ-301", nombre: "Andamio tubular (10 secciones)", clave: ["andamio", "andamios"], tarifa: 1000, estado: "Disponible", unidades: 4 },
        { id: "EQ-302", nombre: "Escalera de extensión 8 m", clave: ["escalera"], tarifa: 350, estado: "Disponible", unidades: 2 }
      ]
    },
    {
      id: "energia", nombre: "Energía y bombeo",
      equipos: [
        { id: "EQ-401", nombre: "Generador eléctrico 5 kW", clave: ["generador", "planta"], tarifa: 1800, estado: "Disponible", unidades: 1 },
        { id: "EQ-402", nombre: "Bomba de agua 2\"", clave: ["bomba"], tarifa: 700, estado: "Disponible", unidades: 2 }
      ]
    }
  ];

  categorias.forEach(function (c) {
    c.equipos.forEach(function (e) {
      e.categoria = c.id;
      if (e.disponibleDesde != null) e.disponibleDesde = dia(e.disponibleDesde);
    });
  });

  /* ---------- Clientes de prueba ---------- */
  // Estados de alquiler: "Confirmado" | "Entregado" | "En curso" | "Atrasado" | "Devuelto" | "Cerrado"
  // Estados de pago: "Pendiente" | "En validación" | "Pagado" | "Vencido"
  function clientes() {
    return [
      {
        perfil: "A",
        nombre: "Carlos Mejía",
        resumen: "2 alquileres activos y pagos pendientes",
        alquileres: [
          {
            id: "ALQ-1007", equipo: "Mezcladora de concreto (1 saco)", corto: "mezcladora", clave: ["mezcladora", "mezcla", "trompo"],
            inicio: dia(-10), fin: dia(4), estado: "En curso", obra: "Residencial Los Prados, Santo Domingo Este",
            contrato: "CON-0507"
          },
          {
            id: "ALQ-1011", equipo: "Compactador de placa", corto: "compactador", clave: ["compactador", "compactadora", "placa"],
            inicio: dia(-3), fin: dia(11), estado: "En curso", obra: "Calle 12, Villa Mella",
            contrato: "CON-0511"
          }
        ],
        pagos: [
          { id: "PAG-3012", alquiler: "ALQ-1007", concepto: "Segunda cuota", monto: 6000, vence: dia(4), estado: "Pendiente", factura: "FAC-15" },
          { id: "PAG-3018", alquiler: "ALQ-1011", concepto: "Primera cuota", monto: 4200, vence: dia(-3), estado: "Pagado", factura: "FAC-12" },
          { id: "PAG-3021", alquiler: "ALQ-1011", concepto: "Segunda cuota", monto: 4200, vence: dia(11), estado: "Pendiente", factura: null }
        ],
        documentos: {
          contratos: [
            { id: "CON-0507", titulo: "Contrato de la mezcladora", alquiler: "ALQ-1007", desde: dia(-10), hasta: dia(4), estado: "Entregado", monto: 21000 },
            { id: "CON-0511", titulo: "Contrato del compactador", alquiler: "ALQ-1011", desde: dia(-3), hasta: dia(11), estado: "Entregado", monto: 16800 }
          ],
          reservas: [
            { id: "RES-0044", titulo: "Andamio tubular (10 secciones)", desde: dia(15), hasta: dia(29), estado: "Reservado" }
          ],
          facturas: [
            { id: "FAC-12", titulo: "Primera cuota del compactador", fecha: dia(-3), monto: 4200, estado: "Pagada" },
            { id: "FAC-15", titulo: "Segunda cuota de la mezcladora", fecha: dia(-1), monto: 6000, estado: "Emitida" }
          ]
        }
      },
      {
        perfil: "B",
        nombre: "Ana Rosario",
        resumen: "1 alquiler, con la devolución atrasada",
        alquileres: [
          {
            id: "ALQ-1015", equipo: "Generador eléctrico 5 kW", corto: "generador", clave: ["generador", "planta"],
            inicio: dia(-20), fin: dia(-1), estado: "Atrasado", obra: "Colmado La Esquina, Los Alcarrizos",
            contrato: "CON-0515"
          }
        ],
        pagos: [
          { id: "PAG-3030", alquiler: "ALQ-1015", concepto: "Cuota final", monto: 3500, vence: dia(-1), estado: "Vencido", factura: "FAC-14" }
        ],
        documentos: {
          contratos: [
            { id: "CON-0515", titulo: "Contrato del generador", alquiler: "ALQ-1015", desde: dia(-20), hasta: dia(-1), estado: "Atrasado", monto: 34200 }
          ],
          reservas: [],
          facturas: [
            { id: "FAC-14", titulo: "Cuota final del generador", fecha: dia(-6), monto: 3500, estado: "Emitida" }
          ]
        }
      },
      {
        perfil: "C",
        nombre: "Pedro Gómez",
        resumen: "Sin alquileres activos",
        alquileres: [],
        pagos: [],
        documentos: {
          contratos: [
            { id: "CON-0480", titulo: "Contrato del andamio", alquiler: "ALQ-0980", desde: dia(-60), hasta: dia(-45), estado: "Cerrado", monto: 15000 }
          ],
          reservas: [],
          facturas: [
            { id: "FAC-09", titulo: "Alquiler del andamio", fecha: dia(-45), monto: 15000, estado: "Pagada" }
          ]
        }
      }
    ];
  }

  var empresa = {
    nombre: "MKastro Alquileres",
    telefono: "(809) 555-0142",
    whatsapp: "(809) 555-0142",
    horario: "Lunes a viernes de 8:00 a. m. a 5:30 p. m. y sábados de 8:00 a. m. a 12:00 m."
  };

  window.MK = window.MK || {};
  window.MK.datos = {
    dia: dia,
    categorias: categorias,
    // Cada llamada devuelve copias nuevas: reiniciar deshace lo hecho en la demo.
    clientes: clientes,
    empresa: empresa
  };
})();
