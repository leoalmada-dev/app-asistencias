# Validación de miPlantel

Con Node 22 y las dependencias instaladas, ejecutá `node --test tests/configuracion.mjs tests/fichas.mjs tests/asistencias.mjs`. Estas pruebas no necesitan red. Para el recorrido completo usá perfiles de navegador nuevos y cuentas sintéticas en una instancia local exclusiva.

## Compilaciones y aislamiento

1. Configurá la instancia de validación con identidad, puertos y volumen propios, registro público deshabilitado y sólo interfaces de loopback. Usá las seis migraciones, la plantilla de recuperación, el origen del preview y su ruta `/restablecer` como retorno autorizado.
2. Con las dos variables públicas indicadas en el README, ejecutá `npm run build:validation` y `npm run build`. Comprobá las precargas y las fronteras de datos con `node tests/compilacion.mjs dist-validation dist`. La compilación de validación debe fallar si le faltan sus parámetros. El modo anterior `asis10` se retiró.
3. Serví la validación con `npm run preview -- --mode validation --host 127.0.0.1 --port 43210 --strictPort` si ése es el origen configurado en Auth. Para comprobar la Beta usá otro puerto y `npm run preview` sin modo. Mantené ambas pruebas separadas de orígenes con datos reales.
4. En la Beta comprobá creación y selección de equipos, partidos, configuración, estadísticas de entrenamientos y reapertura offline. Si actualizás desde un build previo, esperá la instalación del worker nuevo y cerrá todas las pestañas anteriores antes de comprobar el cambio y los registros locales.

## Prueba de API

Usá un proyecto Supabase local descartable con las migraciones de este repositorio aplicadas y dos usuarios sintéticos confirmados. La prueba crea registros nuevos en ambas cuentas y los conserva para inspección. No requiere claves de administración.

Con Node 22, ejecutá `node --env-file=/ruta/privada/pruebas.env tests/altas.mjs`. El archivo local debe definir `VITE_SUPABASE_URL` (http://127.0.0.1 y puerto de la API), `VITE_SUPABASE_PUBLISHABLE_KEY`, `TEST_EMAIL_A`, `TEST_PASSWORD_A`, `TEST_EMAIL_B` y `TEST_PASSWORD_B`. Mantenelo fuera del repositorio.

Comprobá las seis salidas PASS. La prueba exige una sola entidad por UUID ante solicitudes concurrentes y rechaza intentos de cambiar sus datos. Dos altas independientes pueden compartir nombre. También verifica que una práctica nueva requiere la lista completa y que una práctica anterior conserva sus asistencias al sumar jugadores.

## Recorrido con navegador

1. Abrí miPlantel en el origen de validación. Desde **Olvidé mi contraseña**, restablecé el acceso con el correo capturado en el buzón local. Comprobá que el enlace usado se rechaza y que el historial permanece al volver a entrar.
2. Entrá con una cuenta sintética vacía. Creá un plantel de fútbol 7 u 11 y agregá dos jugadores. Con una respuesta perdida, usá **Reintentar alta** en la misma pestaña, incluso tras recargarla.
3. En un perfil independiente, entrá con la misma cuenta. Comprobá la lista, entrá en **Entrenamientos** y guardá una práctica y esperá **Sincronizado**. Agregá otro jugador. Verificá que la práctica registrada mantiene sus dos asistencias y una nueva incluye tres.
4. Cerrá sesión e ingresá con una cuenta diferente. Comprobá que no aparecen los datos anteriores. Verificá que las altas están deshabilitadas al simular desconexión.

## Edición con dos sesiones

Ejecutá `node --test tests/fichas.mjs` para comprobar las combinaciones de campos sin conexión a la API. La prueba de API anterior incluye las ediciones protegidas por revisión, el reenvío del alta original tras una edición, las colisiones de número por plantel y una nueva práctica después de las correcciones.

1. En A, creá un plantel de fútbol 7 con dos jugadores y una práctica con una asistencia. En B, abrí la práctica de la misma cuenta y empezá a editar las notas.
2. En A, cambiá el nombre y la modalidad del plantel. Editá el nombre de quien asistió y asignale un número y dos posiciones distintas. En B, comprobá que el nombre y el número se actualizan sin cambiar la marca ni las notas en curso. Guardá y registrá una segunda práctica. Verificá ambas en A.
3. Intentá asignar el mismo número al otro jugador. La ficha debe seguir disponible para corregir el dato. Podés dejar el número vacío o usarlo en otro plantel.
4. Abrí una ficha en ambos perfiles. Cambiá el nombre en A y el número en B. Guardá en ambos y verificá los dos cambios. Repetí con dos nombres diferentes. Al guardar el segundo deben verse las alternativas, incluso al recargar la pestaña. Cambiá de nuevo el nombre en A antes de elegir en B. Verificá que se actualiza la comparación y se conservan los cambios compatibles.
5. Sin conexión, comprobá que podés consultar la copia y seguir trabajando en prácticas. Las ediciones de fichas requieren conexión. Si una respuesta se pierde, recargá la misma pestaña y reintentá el guardado. Después de confirmar la escritura, **Actualizar lista** solo vuelve a descargar los datos.

## Historial y estadísticas

1. Abrí una práctica en dos perfiles de una cuenta. Desconectá uno desde el navegador, editá las notas y una marca, guardá y reabrí la práctica. En Estadísticas debe figurar el aviso de cambios pendientes. Cambiá las notas en el otro perfil. Reconectá el primero, recargá antes de elegir y conservá una versión. Comprobá que se mantiene la marca compatible y que ambos perfiles coinciden.
2. En **Estadísticas**, cambiá de plantel y filtrá por año y mes. Verificá presencias, faltas y motivos, incluida una incorporación posterior sin marca. Cotejá las filas del Excel y probá las descargas PNG. Volvé a abrir sin red después de que el service worker controle la página.
3. Cerrá sesión incluso sin conexión y recargá. Entrá con otra cuenta y abrí la URL directa anterior. No deben verse los datos de la primera. La base local de Beta debe permanecer intacta.
