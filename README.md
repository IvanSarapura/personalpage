# Portfolio personal

Base de un sitio personal construido con Astro y TypeScript. La página inicial es una estructura provisional; el contenido y la identidad visual están pendientes de definición.

## Requisitos y comandos

Usar Node 22.23.4 (`nvm install` y `nvm use` si se utiliza nvm) y npm. Instalar con `npm ci`.

| Comando                       | Función                                       |
| ----------------------------- | --------------------------------------------- |
| `npm run dev -- --background` | Inicia Astro en segundo plano.                |
| `npm run astro -- dev status` | Consulta el servidor en segundo plano.        |
| `npm run astro -- dev logs`   | Consulta sus registros.                       |
| `npm run astro -- dev stop`   | Detiene el servidor.                          |
| `npm run verify`              | Comprueba formato, lint, tipos y compilación. |
| `npm run format`              | Aplica formato.                               |
| `npm run preview`             | Previsualiza la compilación local.            |

`npm run verify` es también el control ejecutado en CI. Consulta [la evaluación de la base](docs/base-tecnica.md) para conocer los criterios y próximos pasos.
