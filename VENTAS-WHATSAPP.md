# Seguimiento de consultas y ventas de Renova

## Estado de esta entrega

Código preparado en la rama `feat/whatsapp-offline-sales`. Captura **desactivada**
en `views/js/sales-tracking-config.js`. No se publicaron reglas, archivos de hosting,
cambios de Firestore ni conversiones de Google Ads. No se enviaron mensajes.

## Funcionamiento

La landing mayorista conserva el enlace y teléfono de WhatsApp. Al tocarlo se agrega
una referencia aleatoria `RN-` de 24 caracteres y se intenta crear un documento en
`renova-landing / sales_leads`. El documento contiene la referencia, landing,
identificadores publicitarios/UTM permitidos y fecha del servidor. No contiene nombre,
teléfono, email ni texto de la conversación. No se mandan identificadores publicitarios
ni credenciales dentro del mensaje de WhatsApp.

El estado inicial es **Clic en WhatsApp**, nunca contacto recibido ni venta. Una misma
página usa la misma referencia en todos sus botones. Una nueva visita puede tener otra
referencia; no se intenta deduplicar personas. Los GCLID se conservan como máximo 90 días
en este navegador, salvo eliminación/bloqueo del almacenamiento. No recupera atribución
entre dispositivos, contactos anteriores a la instalación o mensajes cuya referencia
el cliente haya borrado. Si falla Firestore, WhatsApp abre igualmente; la referencia
puede no existir en el registro. No se garantiza recuperar una escritura fallida si
el visitante no vuelve a tocar un botón.

En el editor local: **Consultas y ventas** (`/ventas`). Reutiliza la identidad IAM de
Firebase CLI existente en el servidor del editor, sin incluirla en archivos públicos.
Solo admite peticiones desde loopback con Host y Origin locales y cabecera propia.
No publicar el servidor del editor en internet. El usuario de Firebase CLI debe tener
los permisos de lectura/escritura ya necesarios sobre el proyecto `renova-landing`.

El vendedor busca la referencia recibida y marca Contacto recibido, Consulta calificada,
Cotización enviada, Venta concretada o Descartado. Una venta requiere fecha/hora e
importe positivo en ARS. Por ahora se registra **una venta por referencia**. Definir un
criterio consistente de importe (por ejemplo, neto sin IVA, después de descuentos) y
aplicarlo a todas las ventas. El importe de la venta no equivale al margen.

## Publicación, en orden

1. Revisar la rama y actualizar el editor local con estos cambios. `npm ci` dentro de
   `studio`, seguido del mecanismo habitual para abrir el editor.
2. En Firebase Console, proyecto **renova-landing**, copiar/respaldar las reglas vigentes.
   Se agregó `firestore.landings.rules`, combinando las reglas completas de la captura
   proporcionada por el propietario con el nuevo bloque de consultas. Comparar ese
   archivo con la versión vigente en consola antes de usarlo: **no sustituir las reglas
   actuales con `firestore.rules`**, que corresponde a otro esquema. Alternativamente,
   integrar solo `firestore.sales.fragment.rules` dentro de
   `match /databases/{database}/documents`.
   Revisar que no haya otra regla general que permita leer/escribir `sales_leads`;
   Firestore combina permisos con OR. Las consultas públicas solo pueden CREAR el
   documento inicial con campos limitados, nunca leerlo, actualizarlo o borrarlo.
3. Validar las reglas en el emulador o simulador antes de publicar: crear documento
   inicial válido debe pasar; leer/listar, modificar estado/importe, sobrescribir
   referencia, timestamp distinto del servidor, campos extra y otro slug deben fallar.
   Esta entrega no ha validado las reglas contra las reglas completas del proyecto.
   La creación pública no elimina el riesgo de spam; revisar cuotas/alertas y protección
   del proyecto antes de habilitarlo con tráfico real.
4. Actualizar el aviso de privacidad que la landing lee desde Firestore: explicar el
   almacenamiento de origen publicitario, referencias y seguimiento comercial, y el
   uso de datos de atribución para medir ventas en Google Ads. Respetar las decisiones
   de consentimiento existentes antes de activar almacenamiento publicitario. No se
   incluye una CMP ni se presupone consentimiento para enviar teléfonos/emails.
5. Subir al hosting: `distribuidor-de-aceites-lubricantes/index.html`,
   `views/js/sales-tracking-config.js` y `views/js/sales-tracking.js`.
   El generador del editor también incluye estos scripts en futuras exportaciones;
   la captura sigue limitada al slug mayorista en la configuración y reglas.
   El exportador ahora copia sus scripts auxiliares a `studio/export/views/js`.
6. Tras verificar reglas/aviso, cambiar `enabled` a `true` en la configuración del
   hosting. Recargar sin caché. Probar con una URL de prueba `?gclid=TEST_NO_IMPORTAR`,
   tocar WhatsApp **sin enviar mensaje**, verificar referencia y documento inicial.
   Marcar una venta de prueba desde el editor, descargar y revisar CSV. Eliminar el
   documento de prueba desde Firebase Console; **no importar ese GCLID a Ads**.
7. Verificar con un contacto real de anuncio, sin hacer clic deliberadamente en anuncios
   propios: referencia, fecha, importe y origen. Confirmar la importación con vista
   previa y diagnóstico de Google Ads antes de dar por validada la atribución.

## Google Ads: todavía requiere configurar la importación

Crear una acción de importación de ventas desde clics con nombre exacto
**Renova - Venta offline**, valor variable y moneda ARS. Empezar como **secundaria**
para observar las ventas sin cambiar aún las pujas. Configurar/confirmar ventana de
clic de 90 días y etiquetado automático. No reemplazar `whatsapp_click` ni modificar
presupuestos hasta comprobar atribución y volumen.

En **Consultas y ventas → Descargar ventas para Google Ads**, se descargan ventas con
GCLID y fechas válidas dentro de 90 días; se enumeran las excluidas. El archivo usa las
columnas Google Click ID, Conversion Name, Conversion Time, Conversion Value,
Conversion Currency y Order ID. La zona horaria de exportación es Argentina (-0300).
Las ventas sin GCLID (por ejemplo, solo GBRAID/WBRAID u orgánicas) quedan registradas,
pero no entran en este CSV. No atribuirlas artificialmente a Google.

Importar por Google Ads Data Manager, mapear las columnas y revisar la vista previa.
Confirmar que la acción admite GCLID: si la cuenta utiliza una plantilla de conversiones
mejoradas con datos de clientes, revisar su configuración/plantilla específica antes
de subir este archivo. No desactivar ajustes de la cuenta a ciegas. Esta versión no
sube datos automáticamente, no usa teléfonos/emails y no acepta acuerdos por el usuario.

Importar diariamente o con frecuencia suficiente antes del límite de la ventana.
Puede haber demora de procesamiento. La referencia se usa como Order ID estable para
deduplicar. **Editar/borrar una venta local no ajusta ni retrae una conversión ya
importada**: hacerlo expresamente en Ads; no reimportar con otra fecha para corregirla.

Guía oficial: https://support.google.com/google-ads/answer/7014069

## Reversión

Cambiar `enabled` a `false` en el hosting detiene captura y referencias nuevas.
La medición previa GA4/WhatsApp no se modifica por estos scripts. No borrar los
documentos de ventas o reglas anteriores como parte de una reversión de código.

## Comprobaciones locales

Desde `studio`: `node --test tests/sales.test.js` y `npx vite build`.
En el entorno restringido de esta entrega la compilación se verificó con
`npx vite build --configLoader runner`, por restricciones de lectura de directorios
de Windows al empaquetar la configuración. Pasaron 7 pruebas y la compilación.
Se inspeccionó la pantalla con datos ficticios locales. No hubo pruebas de integración
contra Firebase ni una importación real en Ads. Las pruebas no escriben en Firebase
ni suben conversiones a Ads.
