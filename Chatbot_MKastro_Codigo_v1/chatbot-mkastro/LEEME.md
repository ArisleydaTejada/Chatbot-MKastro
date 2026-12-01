# Chatbot MKastro

Asistente conversacional para el cliente final de un negocio de alquiler de equipos y maquinaria.
Proyecto final de Interacción Humano-Computador (Universidad Dominicana O&M).

## Cómo abrirlo

Abre `index.html` con doble clic en Chrome, Edge o Firefox. No necesita internet ni servidor: las fuentes van incluidas.

Al empezar, elige un cliente de prueba. Cada uno muestra un caso distinto:

| Cliente | Caso |
| --- | --- |
| Carlos Mejía | 2 alquileres activos y 2 pagos pendientes: selección de alquiler y caso ambiguo |
| Ana Rosario | 1 alquiler con la devolución atrasada: el bot elige el alquiler sin preguntar |
| Pedro Gómez | Sin alquileres activos: recuperación «¿Quieres solicitar uno?» |

Los datos son simulados y las fechas se calculan a partir de hoy. Reiniciar deshace todo lo hecho en la demo.

## Métricas para el test con usuarios

Abre `metricas.html` para ver el Tiempo en Tarea y la Tasa de Éxito de cada sesión, y descargarlos en CSV.
Antes del test, pulsa «Borrar métricas» para empezar de cero. Cada vez que se elige un cliente cuenta como una sesión nueva.

Una tarea empieza cuando el usuario la elige (por menú o por atajo) y termina cuando ve el resultado (completada), cancela (cancelada) o se va a otra (abandonada).

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `index.html` | Estructura de la interfaz de chat |
| `css/estilos.css` | Paleta «Acero y Señal», temas claro y oscuro, tipografía Inter e IBM Plex Mono |
| `js/datos.js` | Clientes de prueba, catálogo de equipos y datos de contacto (simulados) |
| `js/motor.js` | Reconoce intenciones y palabras clave, tolera tildes y errores de una letra, y detecta mensajes ambiguos |
| `js/app.js` | Conversación, rutas críticas, navegación y manejo de errores |
| `js/almacenamiento.js` | Guardado local: preferencias y métricas anónimas |
| `metricas.html`, `js/metricas.js`, `css/metricas.css` | Página de métricas |

## Qué se guarda en el navegador

El bot inicia con el aviso «Este chatbot no almacena información personal». Para que sea cierto, `almacenamiento.js` guarda en `localStorage` solo:

- El tema elegido (Sistema, Claro u Oscuro).
- La preferencia de avisos de vencimiento (activos, pausados o desactivados).
- Métricas anónimas: tarea, camino (menú o atajo), duración, pasos, errores y resultado.

No guarda nombres, alquileres, montos, mensajes escritos ni archivos de comprobantes.

## Dónde se aplica cada principio

| Principio | Dónde se ve |
| --- | --- |
| Heurística #1 Visibilidad del estado | Indicador «Consultando tu alquiler…», barra «Enviando comprobante…», «Paso 2 de 3», estado «Pendiente de validación» |
| Heurística #6 Reconocer antes que recordar | Botones con equipo y fecha («Mezcladora · vence el 03/12») en vez de pedir números de contrato; resumen antes de confirmar |
| Heurística #8 Diseño minimalista | Dato clave primero, mensajes cortos, «Ver detalle» para lo secundario |
| Heurística #9 Recuperarse de errores | «No entendí, ¿podrías reformularlo?» con opciones; tras 2 fallos, menú y contacto; archivo no válido explicado |
| Regla 2 Atajos | Palabras clave («pagos», «estado», «comprobante», «ya pagué»), barra de accesos rápidos, números «1» a «5», pasos que se omiten |
| Regla 7 Control interno | Menú, Atrás, Cancelar y Reiniciar siempre disponibles; nada se envía sin confirmar; avisos bajo control del usuario; si se despide a mitad de un envío, el bot pregunta antes de salir |
| Cierre de la conversación | «adiós», «chao», «eso es todo» o «No, eso es todo» tras un «gracias»: despedida con un último recordatorio si algo vence pronto |
| Ley de Hick | Máximo 5 opciones por paso; solo el último grupo de botones está activo |
| WCAG 2.1 | Texto ≥ 4,5:1 y bordes de controles ≥ 3:1 en ambos temas, estados con ícono y texto, botones de 44 px, navegación con teclado, `role="log"` para lectores de pantalla, respeta «reducir movimiento» |
