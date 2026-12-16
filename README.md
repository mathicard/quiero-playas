# ¿A qué playa vamos? · La Paloma

Página que recomienda la mejor playa de La Paloma, el faro y La Pedrera según el viento, las olas, la temperatura y la nubosidad. Usa los datos gratuitos de [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La página |
| `playas.js` | Lista de playas (orientación y reparo) y cálculo del puntaje. Lo usan la página y el bot |
| `config.js` | Dirección de la base de Firebase para los "me gusta" |
| `bot/enviar-ranking.mjs` | Arma el ranking del día y lo manda por Telegram |
| `.github/workflows/ranking-diario.yml` | Corre el bot cerca de las 8 y las 15, y a las 19:50 manda un aviso solo si al día siguiente pinta un día ideal |
| `firebase-reglas.json` | Reglas de seguridad de la base: "me gusta" y reportes de la gente |
| `sw.js` y `manifest.webmanifest` | Permiten instalar la página como app y abrir la última versión sin internet |
| `bot/fuentes.mjs` | Lee el pronóstico y las advertencias de INUMET y los comunicados de cianobacterias del Ministerio de Ambiente |
| `.github/workflows/fuentes-oficiales.yml` | Cada 3 horas guarda esas fuentes en `data/oficial.json`, que usa la página |

## 1. Publicar en GitHub Pages

1. Entrá a github.com (creá una cuenta si no tenés) y tocá **New repository**. Nombre: `quiero-playas`. Marcá **Public**. Crear.
2. En el repositorio vacío tocá **uploading an existing file**. Arrastrá `index.html`, `playas.js`, `config.js`, `README.md`, `firebase-reglas.json` y la carpeta `bot`. Tocá **Commit changes**.
3. La carpeta `.github` suele quedar oculta en la computadora. Creala a mano: **Add file → Create new file**, escribí como nombre `.github/workflows/ranking-diario.yml`, pegá el contenido de ese archivo y tocá **Commit changes**.
4. Andá a **Settings → Pages**. En **Source** elegí **Deploy from a branch**, rama `main`, carpeta `/ (root)`. Guardar.
5. En uno o dos minutos la página queda en `https://mathicard.github.io/quiero-playas/`.

Para cambiar algo después, abrí el archivo en GitHub, tocá el lápiz, editá y guardá. La página se actualiza sola.

## 2. Activar los "me gusta" y los reportes (Firebase, gratis)

1. Entrá a [console.firebase.google.com](https://console.firebase.google.com/) con una cuenta de Google y creá un proyecto (podés desactivar Google Analytics).
2. En el menú, **Realtime Database → Create database**. Elegí una ubicación y arrancá en **modo bloqueado**.
3. En la pestaña **Rules**, borrá lo que hay, pegá el contenido de `firebase-reglas.json` y tocá **Publish**. Estas reglas dejan leer los votos y solo sumar o restar de a uno, y dejan agregar reportes de "cómo está ahora" (agua, gente, viento, medusas) que no se pueden modificar ni borrar. Si ya tenías reglas anteriores, volvé a pegar este archivo para activar los reportes.
4. Copiá la dirección de la base que aparece arriba (algo como `https://quiero-playas-default-rtdb.firebaseio.com`).
5. En GitHub, editá `config.js` y pegala entre las comillas de `FIREBASE_URL`. Guardar.

Cada teléfono puede dar un "me gusta" por playa por día y un reporte de cada tipo por playa por hora. No hay usuarios ni contraseñas, así que alguien con mala intención podría inflar los números; para uso familiar alcanza.

## 3. Mensaje diario por Telegram

1. En Telegram, hablale a **@BotFather**, mandá `/newbot` y seguí los pasos. Te da un **token** (guardalo, es secreto).
2. Creá un grupo con tu familia y agregá el bot. En el grupo mandá `/start@NOMBRE_DE_TU_BOT`.
3. En el navegador abrí `https://api.telegram.org/botTU_TOKEN/getUpdates`. Buscá `"chat":{"id":` y copiá el número (en grupos empieza con `-`).
4. En GitHub, **Settings → Secrets and variables → Actions**:
   - Pestaña **Secrets**, botón **New repository secret**: `TELEGRAM_TOKEN` con el token y `TELEGRAM_CHAT_ID` con el número del grupo.
   - Pestaña **Variables** (opcional): `FIREBASE_URL` con la dirección de Firebase, para que el mensaje diga cuál fue la playa más votada ayer. El link de la página ya va incluido; si algún día cambia, cargalo en `SITE_URL`.
5. Pestaña **Actions → Ranking diario por Telegram → Run workflow** para probarlo. Podés elegir el turno (mañana o tarde) o dejarlo en auto. Si llega el mensaje, desde mañana sale solo dos veces por día: cerca de las 8, con la mejor playa hora por hora de 8 a 13, y cerca de las 15, con la de 15 a 19.

GitHub puede atrasar unos minutos los envíos programados. Si el repositorio pasa 60 días sin cambios, GitHub pausa el envío diario y te avisa por mail: se vuelve a activar con un clic en la pestaña Actions.

## 4. Ajustar las playas

Las orientaciones iniciales son estimadas. Para corregirlas para todos, editá `face` (grados hacia el mar) y `shelter` (reparo) en `playas.js`. Desde la página también se pueden probar valores en "Ajustar playas", pero eso solo cambia en tu teléfono.

## 5. Fuentes oficiales

Cada 3 horas, el workflow "Fuentes oficiales" lee el pronóstico de INUMET para la zona Este, las advertencias de INUMET que mencionen Rocha, La Paloma o La Pedrera, y los comunicados del Ministerio de Ambiente sobre cianobacterias en la zona de las últimas 3 semanas. Lo guarda en `data/oficial.json`, y la página y el bot lo muestran.

Ninguna de estas fuentes tiene una API oficial documentada: se leen del propio sitio de cada organismo. Si un sitio cambia, esa parte deja de aparecer, pero el resto sigue funcionando. En `data/oficial.json`, el campo `errores` muestra qué fuente falló.

## Recomendación del día con IA (opcional)

La caja "Recomendación del día" se arma sola con las reglas de la página (mejor playa y horario, viento, temperatura, lluvia, UV). Si querés que el texto lo escriba una IA:

1. Entrá a https://aistudio.google.com/apikey y creá una clave gratis (Gemini).
2. En GitHub: **Settings → Secrets and variables → Actions → New repository secret**, nombre `GEMINI_API_KEY`.
3. En **Actions → Resumen del día con IA → Run workflow** para probarlo. Después corre solo a las 06:50 y 12:50.

Si la IA falla o no hay clave, la página sigue mostrando el resumen automático. La IA escribe el resumen de "Sol y baño" para todas las playas; en las otras actividades se usa el automático.
