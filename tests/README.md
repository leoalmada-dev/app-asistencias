# Altas en miPlantel

El piloto usa el modo de Vite `asis10`. Las altas requieren conexión y una cuenta ya creada en Auth local. El registro público sigue deshabilitado. El build normal de Beta se mantiene separado.

## Prueba de API

Usá un proyecto Supabase local descartable con las migraciones de este repositorio aplicadas y dos usuarios sintéticos confirmados. La prueba crea registros nuevos en ambas cuentas y los conserva para inspección. No requiere claves de administración.

Con Node 22, ejecutá `node --env-file=/ruta/privada/pruebas.env tests/altas.mjs`. El archivo local debe definir `VITE_SUPABASE_URL` (http://127.0.0.1 y puerto de la API), `VITE_SUPABASE_PUBLISHABLE_KEY`, `TEST_EMAIL_A`, `TEST_PASSWORD_A`, `TEST_EMAIL_B` y `TEST_PASSWORD_B`. Mantenelo fuera del repositorio.

Comprobá las tres salidas PASS. La prueba exige una sola entidad por UUID ante solicitudes concurrentes y rechaza intentos de cambiar sus datos. Dos altas independientes pueden compartir nombre. También verifica que una práctica nueva requiere la lista completa y que una práctica anterior conserva sus asistencias al sumar jugadores.

## Recorrido con navegador

1. Con las dos variables públicas de Vite disponibles, ejecutá `npm run build -- --mode asis10` y serví el build en el origen local configurado para Auth.
2. Entrá con una cuenta sintética vacía. Creá un plantel de fútbol 7 u 11 y agregá dos jugadores. Con una respuesta perdida, usá **Reintentar alta** en la misma pestaña, incluso tras recargarla.
3. En un perfil independiente, entrá con la misma cuenta. Comprobá la lista, guardá una práctica y esperá **Sincronizado**. Agregá otro jugador. Verificá que la práctica registrada mantiene sus dos asistencias y una nueva incluye tres.
4. Cerrá sesión e ingresá con una cuenta diferente. Comprobá que no aparecen los datos anteriores. Verificá que las altas están deshabilitadas al simular desconexión.
