# Tienda Rosario — Resumen Técnico y Contexto para IA

Aplicación web de catálogo y gestión de precios (en Soles peruanos `S/`) para bodega peruana, con sincronización en tiempo real en **Cloud Firestore**, caché offline y buscador híbrido de imágenes.

## 1. Stack y Despliegue
- **Frontend**: HTML5 + CSS3 + JavaScript Vanilla (sin bundler ni framework).
- **Base de datos**: Firebase Cloud Firestore (SDK Compat `10.14.1`, proyecto `tienda-rosario-8c860`).
- **Servidor local opcional**: Node.js (`server.js` en `http://127.0.0.1:3456`) para desarrollo y proxy de imágenes de supermercados peruanos.
- **Hosting**: Compatible con **Firebase Hosting** (`firebase.json`) y **GitHub Pages** (rutas relativas; `.gitignore` excluye `.firebase/`, `node_modules/`, logs).

## 2. Archivos del Proyecto
- `index.html`: SPA de 2 vistas (`#viewHome` y `#viewCatalog`), fuentes `Playfair Display` + `DM Sans`, navegación inferior móvil (`.bottom-nav`), modales (`#productDetailModal`, `#productModal`, `#categoriesModal`, `#deleteModal`) y notificaciones (`#toastRegion`). Scripts cargados con `defer`.
- `styles.css`: Sistema visual cálido estilo *La Despensa* (`#f7f6f0` fondo, `#1b3024` texto, `#28513a` precios tabulares, `#254b36` primario). Tarjetas `1:1` para categorías (`4/3/2` cols) y productos (`4/3/2` cols + modo Lista `.is-list-view`), modal de detalle `1:1` (`2` cols >640px / `1` col ≤640px), `content-visibility: auto` y `@media print` para exportar PDF.
- `app.js`: Suscripción en tiempo real (`onSnapshot`), persistencia offline (`db.enablePersistence({ synchronizeTabs: true })`), caché en `localStorage` (`tr_categories_cache`, `tr_products_cache`, `tr_view_mode`, `tr_sort_by`, `tr_large_text`), búsqueda indexada (`_searchKey`, debounce `90ms`, atajo `/`), ordenamiento, selección múltiple en lote (`db.batch()` en chunks de `400`), CRUD completo y selector híbrido de imágenes.
- `catalog-data.js`: Módulo UMD (`window` + `module.exports`) con `11` categorías y `328` productos base peruanos como respaldo offline y semilla inicial.
- `server.js`: Servidor estático con `Cache-Control` (`max-age=3600` imágenes, `no-cache` HTML/CSS/JS) y endpoint `GET /api/store-images` que consulta las APIs públicas VTEX de **Plaza Vea**, **Metro** y **Wong**.
- `img/`: `8` fotos `.jpg` de productos (`640×640`), `9` portadas `.jpg` de categorías (`512×512`) y `15` ilustraciones `.svg` con fondo `#e9eddf`.
- `firestore.rules`, `firebase.json`, `.firebaserc`, `.gitignore`.

## 3. Modelo de Base de Datos (Cloud Firestore)
- **Colección `categorias`** (`11` docs):
  - `name` (`string`, requerido > 0), `emoji` (`string`), `order` (`number`).
  - Categorías actuales: `Gaseosas`, `Galletas`, `Golosinas`, `Bebidas alcohólicas`, `Abarrotes`, `Lácteos y Pan`, `Helados`, `Aguas, Jugos y Energizantes`, `Snacks y Piqueos`, `Papel Higiénico y Limpieza`, `Cuidado Personal`.
- **Colección `productos`** (`344` docs totales: `16` originales + `328` sembrados):
  - `name` (`string`, requerido > 0), `price` (`number`, `>= 0`), `category` (`string`), `unit` (`string`), `image` (`string`: ruta `img/...`, URL `https://...` o `data:image/jpeg;base64,...`), `createdAt` (`number`).
- **Reglas (`firestore.rules`)**: lectura y borrado abiertos (`true`); creación/actualización valida `name` string no vacío y en `productos` además `price >= 0` numérico y `category` string.

## 4. Funcionalidades Clave
- **Vistas y Filtros**: Inicio con tarjetas cuadradas `1:1` con fotografía por categoría; Catálogo con vista **Cuadrícula / Lista**, ordenamiento (*Categoría*, *Precio asc/desc*, *A–Z*), búsqueda por nombre/categoría/presentación y modo **Letra grande**.
- **Depuración en Lote**: Modo **Seleccionar** (`#toggleSelectModeBtn`) para marcar múltiples productos y eliminarlos en lote con `db.batch()`.
- **Sistema Híbrido de Imágenes (`#productModal`)**:
  1. **Buscar imagen**: combina `Nombre + Presentación`, consulta `/api/store-images` (Plaza Vea, Metro, Wong) + Open Food Facts + Open Products/Beauty Facts + Wikimedia Commons, y ordena priorizando tiendas peruanas y coincidencia exacta de tamaño (`3L`, `1.5L`, `750ml`, etc.). Al elegir una miniatura guarda solo la URL `https://...`.
  2. **Enlace URL**: pegado directo de URL externa ligera con `referrerpolicy="no-referrer"` y fallback automático si falla la carga.
  3. **Subir foto**: compresión en `<canvas>` (máx. `480px`, JPEG `0.72`) hacia Firestore cuando no existe imagen en línea.
