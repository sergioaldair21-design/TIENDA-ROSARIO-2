# Tienda Rosario — Resumen Técnico y Contexto para IA

Aplicación web de catálogo y gestión de precios (en Soles peruanos `S/`) para bodega peruana, con sincronización en tiempo real en **Cloud Firestore**, caché offline, modo usuario/administrador dual, tema claro/oscuro y buscador híbrido de imágenes.

## 1. Stack y Despliegue
- **Frontend**: HTML5 + CSS3 + JavaScript Vanilla (sin bundler ni framework).
- **Base de datos y Auth**: Firebase Cloud Firestore + Firebase Authentication (SDK Compat `10.14.1`, proyecto `tienda-rosario-8c860`).
- **Servidor local opcional**: Node.js (`server.js` en `http://127.0.0.1:3456`) para desarrollo y proxy de imágenes de supermercados peruanos.
- **Hosting y CI/CD**: Despliegue automático a **Firebase Hosting** (`https://tienda-rosario-8c860.web.app`) mediante **GitHub Actions** (`.github/workflows/firebase-hosting-merge.yml` al hacer push a `main` y `firebase-hosting-pull-request.yml` para previews). `firebase.json` excluye archivos de documentación/respaldo; `.gitignore` excluye `.firebase/`, `node_modules/` y logs.

## 2. Archivos del Proyecto
- `index.html`: SPA de 2 vistas (`#viewHome` y `#viewCatalog`), script síncrono inicial de tema en `<head>`, fuentes `Playfair Display` (`500;600`) + `DM Sans` (`400;500;600`), controles de cabecera (`PDF`, `Aa`, tema claro/oscuro y candado `#adminToggleBtn`), navegación inferior móvil (`.bottom-nav`), modales (`#productDetailModal`, `#productModal`, `#categoriesModal`, `#deleteModal`, `#adminModal`) y notificaciones (`#toastRegion`). Scripts cargados con `defer` (`styles.css?v=20`, `catalog-data.js?v=16`, `app.js?v=18`).
- `styles.css`: Sistema visual cálido pulido (`unslop`) en retícula de `4px`, radios anidados (`4px`–`16px`), chrome neutro, acento único (`#254b36` en claro / `#52a476` en oscuro), tema oscuro completo (`:root[data-theme="dark"]` sobre `#151816`), visibilidad condicional `body:not(.is-admin) .admin-only`, tarjetas `1:1` para categorías y productos (`4/3/2` cols + modo Lista `.is-list-view`), `content-visibility: auto` y `@media print` forzado en claro para exportar PDF.
- `app.js`: Suscripción en tiempo real (`onSnapshot`), persistencia offline (`db.enablePersistence({ synchronizeTabs: true })`), caché en `localStorage` (`tr_categories_cache`, `tr_products_cache`, `tr_view_mode`, `tr_sort_by`, `tr_large_text`, `tr_theme`, `tr_admin_pin_hash`), búsqueda indexada (`_searchKey`, debounce `90ms`, atajo `/`), ordenamiento, selección múltiple en lote (`db.batch()` en chunks de `400`), modo administrador dual (Firebase Auth + PIN SHA-256 en `sessionStorage`) y selector híbrido de imágenes.
- `catalog-data.js`: Módulo UMD (`window` + `module.exports`) con `11` categorías y `328` productos base peruanos como respaldo offline y semilla inicial.
- `server.js`: Servidor estático con `Cache-Control` (`max-age=3600` imágenes, `no-cache` HTML/CSS/JS) y endpoint `GET /api/store-images` que consulta las APIs públicas VTEX de **Plaza Vea**, **Metro** y **Wong**.
- `img/`: `8` fotos `.jpg` de productos (`640×640`), `9` portadas `.jpg` de categorías (`512×512`) y `15` ilustraciones `.svg` con fondo `#e9eddf`.
- `firestore.rules`, `firebase.json`, `.firebaserc`, `.gitignore`, `.github/workflows/`.

## 3. Modelo de Base de Datos (Cloud Firestore)
- **Colección `categorias`** (`11` docs):
  - `name` (`string`, requerido > 0), `emoji` (`string`, opcional en BD; la UI usa miniaturas fotográficas), `order` (`number`).
  - Categorías actuales: `Gaseosas`, `Galletas`, `Golosinas`, `Bebidas alcohólicas`, `Abarrotes`, `Lácteos y Pan`, `Helados`, `Aguas, Jugos y Energizantes`, `Snacks y Piqueos`, `Papel Higiénico y Limpieza`, `Cuidado Personal`.
- **Colección `productos`**:
  - `name` (`string`, requerido > 0), `price` (`number`, `>= 0`), `category` (`string`), `unit` (`string`), `image` (`string`: ruta `img/...`, URL `https://...` o `data:image/jpeg;base64,...`), `createdAt` (`number`).
- **Reglas (`firestore.rules`)**: lectura y borrado abiertos (`true`) para compatibilidad con el acceso por PIN rápido; creación/actualización valida `name` string no vacío y en `productos` además `price >= 0` numérico y `category` string.

## 4. Funcionalidades Clave
- **Modo Usuario vs. Modo Administrador**:
  - **Modo Usuario (por defecto)**: vista de solo lectura limpia (sin botones de crear, editar o eliminar en Inicio, Catálogo ni detalle).
  - **Modo Administrador (`#adminToggleBtn`)**: acceso dual desde `#adminModal` mediante **Correo y clave** (Firebase Auth) o **PIN rápido** (SHA-256, PIN inicial `2026`, personalizable en `localStorage` desde la sesión activa). Habilita `Nuevo producto`, `Editar categorías`, `Seleccionar` (eliminación en lote) y edición/borrado en detalle.
- **Vistas, Tema y Accesibilidad**: Inicio con tarjetas `1:1` fotográficas por categoría; Catálogo en **Cuadrícula / Lista**, ordenamiento (*Por categoría*, *Menor precio*, *Mayor precio*, *Nombre A–Z*), búsqueda rápida (`/` o `Ctrl/Cmd+K`), botón **Modo claro / oscuro** (`prefers-color-scheme` por defecto) y botón compacto **`Aa`** para texto grande.
- **Sistema Híbrido de Imágenes (`#productModal`)**:
  1. **Buscar imagen**: combina `Nombre + Presentación`, consulta `/api/store-images` (Plaza Vea, Metro, Wong) + Open Food Facts + Open Products/Beauty Facts + Wikimedia Commons, y ordena priorizando tiendas peruanas y coincidencia exacta de tamaño (`3L`, `1.5L`, `750ml`, etc.). Al elegir una miniatura guarda solo la URL `https://...`.
  2. **Enlace URL**: pegado directo de URL externa ligera con `referrerpolicy="no-referrer"` y fallback automático si falla la carga.
  3. **Subir foto**: compresión en `<canvas>` (máx. `480px`, JPEG `0.72`) hacia Firestore cuando no existe imagen en línea.
