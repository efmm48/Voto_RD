# VotoRD Blockchain v2.0

## Descripción
VotoRD Blockchain es una plataforma de votación electrónica de alta seguridad diseñada para las Elecciones Nacionales de la República Dominicana 2026. Utiliza tecnología Blockchain para garantizar la inmutabilidad de los votos, transparencia total y verificación en tiempo real a través de una red de nodos regionales.

## Características Principales
- **Inmutabilidad Blockchain**: Cada voto es un bloque en la cadena, verificado por múltiples nodos.
- **Red de Nodos Distribuidos**: Nodos regionales validan la integridad de la red constantemente.
- **Seguridad Biométrica y Cédula**: Validación de identidad mediante número de cédula y CAPTCHA.
- **Reportes Oficiales**: Generación de reportes con códigos QR para verificación externa.
- **Panel de Administración**: Gestión completa de candidatos, configuración de elecciones y monitoreo de red.

## Manual de Usuario
El manual de usuario detallado está integrado directamente en la aplicación. Para acceder a él:
1. Inicie sesión en el sistema.
2. Haga clic en el botón **"Manual de Uso"** en la barra de navegación superior.

## Guía de Producción (Entorno Local como Servidor)

Para poner esta aplicación en producción en un entorno local que actúe como servidor, siga estos pasos:

### Requisitos Previos
- Node.js (v18 o superior)
- npm o yarn
- Una conexión a internet estable para la sincronización con Firebase.

### Pasos de Instalación

1. **Clonar o Descargar el Proyecto**:
   Asegúrese de tener todos los archivos en una carpeta dedicada en su servidor local.

2. **Instalar Dependencias**:
   Abra una terminal en la raíz del proyecto y ejecute:
   ```bash
   npm install
   ```

3. **Configuración de Variables de Entorno**:
   Cree un archivo `.env` en la raíz del proyecto (basado en `.env.example`) y configure las claves de Firebase y otras variables necesarias.

4. **Compilación para Producción**:
   Genere los archivos optimizados para producción:
   ```bash
   npm run build
   ```

5. **Servidor de Producción**:
   Para servir la aplicación de forma profesional, se recomienda usar un servidor HTTP como `serve` o configurar un servidor Nginx/Apache apuntando a la carpeta `dist/`.
   
   Usando `serve`:
   ```bash
   npx serve -s dist -l 3000
   ```

6. **Acceso desde la Red Local**:
   Para que otros nodos o votantes accedan, deben usar la IP local del servidor. Por ejemplo: `http://192.168.1.100:3000`.

7. **Mantenimiento**:
   - Monitoree los logs del servidor.
   - Asegúrese de que el puerto 3000 (o el configurado) esté abierto en el firewall del servidor.

---
**Créditos**: Creado por: Eugenio F. Martínez Mora, con la con la boracion de Gemini, 5 de abril de 2026
