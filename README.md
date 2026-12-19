# miPlantel

El desarrollo habitual usa una cuenta personal para gestionar varios planteles y continuar el mismo historial desde otro dispositivo. La entrada es `src/main.jsx`. React Router, el tema, la navegación, el selector y las estadísticas de entrenamientos se comparten con la Beta.

| Entorno | Comando | Datos y salida |
| --- | --- | --- |
| Desarrollo | `npm run dev` | Cuenta en el proyecto Supabase configurado para desarrollo. La interfaz de acceso indica si falta la configuración. |
| Validación | `npm run build:validation` | Mismos componentes de cuenta y service worker con precarga. Genera `dist-validation/` para servir en un origen aislado. |
| Producción durante la transición | `npm run build` | Genera `dist/` con las rutas y la base local de la Beta. Las variables de Supabase por sí solas no activan cuentas en esta compilación. |

## Desarrollo por cuenta

Usá Node 22 y `npm ci`. Configurá por entorno `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` mediante el proceso de Vite. La URL debe ser el origen HTTPS del servicio o HTTP de loopback para una instancia local. Usá únicamente una clave publicable. Mantené credenciales, datos de prueba y archivos de configuración privados fuera de Git.

La configuración de Supabase para desarrollo local está en `supabase/config.jsonc`. Usa la API en el puerto 43311, correo local en 43314 y retorno a `http://127.0.0.1:43310/restablecer`. La instancia requiere las migraciones y la plantilla de este repositorio. El registro público está deshabilitado. Probá con cuentas confirmadas aprovisionadas en el entorno aislado. [Guía de validación](tests/README.md).

- **Planteles** permite crear y editar planteles y jugadores con conexión. Los cambios se guardan en PostgreSQL. Las operaciones verifican la identidad y las revisiones de las fichas.
- **Entrenamientos** permite registrar prácticas, corregir notas y asistencias y resolver conflictos. Con una sesión y una copia preparadas, las prácticas se pueden editar sin red. El dispositivo conserva la cola y reintenta al reconectar.
- **Estadísticas** muestra el historial del plantel seleccionado, incluidos cambios pendientes de ese dispositivo. Conserva filtros, tabla, gráfico y descargas. Una práctica sin marca para un jugador cuenta en el denominador histórico pero no suma una falta.
- Para restablecer la contraseña, solicitá el enlace desde el ingreso. El retorno de Auth debe coincidir con el origen y la ruta de recuperación de cada entorno.

## Transición de la Beta

El build de producción conserva por ahora la gestión local de partidos, participaciones, campeonatos, bajas, configuración y respaldos. La cuenta no lee ni transforma esa base. Cada modo y origen de API tiene su propia sesión y copia. Usá también orígenes web separados para evitar que un service worker controle otra versión. Los datos que quedaron en ensayos anteriores no se importan automáticamente.

Antes de cambiar la versión publicada, verificar preservación del historial, cobertura deportiva y offline, política de altas, servicios remotos, correo y restauración. Comprobar también los retornos de Auth, la entrega de `index.html` al abrir rutas directas y los efectos automáticos de Git en el alojamiento. Compilar localmente no publica el resultado.

## Referencia de la Beta 2.0

Las secciones siguientes describen el funcionamiento de la versión local durante la transición.

## ✨ Introducción

Esta aplicación está pensada para clubes, delegados, entrenadores y familias que buscan **profesionalizar la gestión y el control de asistencia, partidos, jugadores y campeonatos** de fútbol infantil, de forma sencilla y totalmente **offline**.

Desarrollada como una **PWA** (Progressive Web App), permite registrar y analizar la actividad de equipos/categorías desde cualquier dispositivo, sin depender de servicios externos ni de internet.

---

## ⚠️ Advertencias importantes

- **Beta pública**: aunque estable, aún puede haber detalles menores pendientes o mejoras en camino.
- **Datos locales**: toda la información se guarda **solo en el navegador**. No hay sincronización automática en la nube.
- **Backup manual**: recuerda realizar copias de seguridad periódicas desde el menú de configuración.
- **No compatible con múltiples dispositivos al mismo tiempo**: los datos no se comparten automáticamente entre computadoras o teléfonos.
- **Exportar antes de actualizar la app**: si cambias de navegador, equipo o reinstalas la app, realiza antes un backup y luego restaura.

---

## 💡 Sugerencias de uso y buenas prácticas

- Crea primero el **equipo/categoría**. Todo lo que registres se asociará al equipo seleccionado.
- **Carga la plantilla de jugadores** y, si es posible, define sus posiciones y números.
- Utiliza los **campeonatos** para separar partidos de diferentes torneos y poder filtrar estadísticas fácilmente.
- Marca a los jugadores inactivos si ya no participan, así conservarás el historial sin mezclarlos en nuevos partidos o prácticas.
- Utiliza las funciones de **backup** y **restauración** con frecuencia, especialmente antes de actualizaciones o limpiezas de datos.
- Explora la app en modo escritorio y móvil: todo está optimizado para ambos entornos.

---

## 🚀 ¿Qué trae la Beta 2.0?

### Principales novedades y mejoras

- **Gestión de campeonatos/torneos**: módulo dedicado, selección rápida desde partidos, creación ágil.
- **Equipos reutilizables y selección global**: todo es multi-equipo, siempre sabés en cuál estás trabajando.
- **Jugadores activos/inactivos**: filtro automático, ayuda visual, sin riesgo de errores.
- **Tablas y formularios pro**: ordenables, filtrables, comprimidos en móvil y con tooltips e íconos explicativos.
- **Badges y colores para campeonatos**: identifica de un vistazo el tipo de torneo o partido.
- **Acciones directas**: edición y eliminación siempre a mano, con confirmaciones flotantes y modales de seguridad.
- **Backup y restauración mejorados**: ahora con mensajes claros y advertencias.
- **Cierre automático del menú al seleccionar equipo**: experiencia mobile más cómoda y profesional.
- **Mejoras de usabilidad**: ayudas contextuales, navegación optimizada y edición rápida de registros.

---

## 📝 Funcionalidades principales (Beta 2.0)

### 🏆 Equipos y campeonatos
- Crear, editar y eliminar equipos/categorías.
- Selección global visible (navbar).
- Gestión completa de campeonatos (alta, edición, activación/inactivación, borrado).
- Agregar campeonatos desde la pantalla de partidos.

### 👥 Jugadores
- Alta, edición, baja y reactivación de jugadores.
- Asignación de número, posiciones y estado.
- Solo activos en nuevas asignaciones; inactivos quedan visibles para historial.

### 📅 Entrenamientos (Prácticas)
- Registro de cada práctica: fecha, hora, lugar, duración.
- Control detallado de asistencias con motivo.
- Edición avanzada: campos comprimidos, badges de inactivo, tooltips, edición masiva.

### 🏟️ Partidos
- Registro de rival, torneo, goles, duración, etc.
- Participaciones y cambios gestionados fácil.
- Botón de alta rápida de campeonato junto al select.
- Sólo jugadores activos pueden ser agregados a nuevos partidos.
- Resumen automático del partido: participantes, minutos jugados, goleadores, etc.

### 📈 Estadísticas y reportes
- Estadísticas de asistencia y partidos, filtradas por año, mes, torneo.
- Exportación a Excel y gráficos.
- Análisis de posiciones y roles de cada jugador.

### 💾 Backup y restauración
- Exportación/importación de datos desde configuración.
- Confirmaciones flotantes y advertencias.

### 🖥️ Experiencia de usuario
- PWA instalable: funciona offline y se puede agregar a inicio.
- Navegación y tablas responsive, controles comprimidos en móvil.
- Iconos claros (React-Icons), badges de colores y tooltips explicativos.
- Menú hamburguesa se cierra automáticamente.

---

## 📱 Instalación como PWA

- Desde el navegador (Chrome/Edge móvil o escritorio), abre la app y selecciona “Agregar a la pantalla de inicio”.
- La app funcionará offline y se puede usar como una app nativa desde el celular o tablet.

---

## 📝 Changelog Beta 2.0

-  Orden y visualización mejorada en listados de partidos, entrenamientos y campeonatos.
- Nuevos iconos, badges y tooltips en toda la app.
- Botón para agregar campeonatos directo desde el formulario de partidos.
- Confirmaciones y alertas visuales para cada acción.
- Resumen de asistencia y goles por partido.
- Accesibilidad y diseño responsive mejorado.
- Corrección de errores menores y limpieza de código.
- Feedback automático en todas las operaciones (agregar, editar, eliminar).
- Backups integrados y advertencias de borrado.
- Mejor gestión de datos de inactivos.

---

## 👨‍💻 Créditos y agradecimientos
- Desarrollado por: Leonardo Almada
- Inspirado en necesidades reales de gestión de clubes infantiles.

---

## 📝 Licencia

- Licencia MIT — uso libre con atribución.

---