# Base actual de Auth y Post

## Alcance

CRUD de publicaciones autenticado, registro, login y consulta de sesión. Todavía no existen subastas ni ofertas. Por eso el propietario puede editar o eliminar su publicación: cuando se implementen ofertas, estas operaciones deberán incorporar las restricciones del ciclo de la subasta.

## Contrato HTTP

| Método | Ruta | Resultado |
| --- | --- | --- |
| POST | /auth/register | 201: id, name, email, token |
| POST | /auth/login | 200: id, name, email, token |
| GET | /auth/me | 200: id, name, email; requiere JWT |
| POST | /post | 201: publicación creada |
| GET | /post?page=1&limit=20 | 200: items, total, page, limit |
| GET | /post/:id | 200: publicación |
| PATCH | /post/:id | 200: publicación actualizada; solo propietario |
| DELETE | /post/:id | 204 sin cuerpo; solo propietario |

Todas las rutas /post requieren Authorization: Bearer <token>. POST /post/create-post sigue disponible como alias compatible de la ruta anterior. Los identificadores son UUID. El listado admite entre 1 y 100 registros por página.

Ejemplo de creación:

```json
{
  "name": "Cámara",
  "description": "Cámara usada en buen estado",
  "startingPrice": "150.00",
  "image": "https://example.com/camera.jpg"
}
```

startingPrice sustituye a firstBet en la entrada y price en la salida. Es el monto inicial fijado por el propietario, no la primera oferta de otro usuario. Se transmite como texto decimal positivo, con hasta 10 dígitos enteros y 2 decimales. PostgreSQL conserva el valor como numeric y devuelve texto: no se convierte a Number ni se hace aritmética de dinero en punto flotante. La representación recibida puede conservar una escala diferente; no se garantiza que siempre termine en .00.

image es opcional; PATCH con image: null elimina su referencia. Los otros campos no aceptan null. PATCH vacío produce 400. No hay carga de archivos. userId se obtiene del JWT y no se acepta en el body.

## Responsabilidades

- JwtAuthGuard y JwtStrategy verifican el token y que el usuario aún exista. La estrategia rechaza un payload sin UUID antes de consultar la base.
- CurrentUser lee la identidad ya validada.
- Los DTOs y pipes validan la entrada; ParseUUIDPipe valida los parámetros de las rutas.
- PostService consulta la publicación y comprueba su propietario antes de modificarla. Las escrituras incluyen id y userId como condición.
- Los repositorios persisten los datos. La clave foránea existente mantiene el vínculo con users.

Las respuestas distinguen 400 (entrada inválida), 401 (sin autenticación válida), 403 (otro propietario), 404 (publicación inexistente) y 409 (email ya registrado).

Registro utiliza bcrypt asíncrono y exige 8 caracteres, mayúscula, minúscula y número, con un límite de 72 bytes. Login solo valida el formato básico de la entrada, para permitir cuentas existentes. Los emails mantienen la comparación exacta existente: normalizar mayúsculas requiere revisar posibles duplicados en los datos antes de cambiar esa política.

## Persistencia y cambios de esquema

La propiedad startingPrice se mapea explícitamente a la columna existente price. No se renombró ni convirtió esa columna. Se añadieron createdAt/updatedAt en users y posts, y un índice para posts.userId. No se ejecutó la aplicación contra la base durante esta intervención.

El proyecto todavía tiene synchronize: true: al arrancar, TypeORM aplicará las diferencias de esquema. Las fechas asignadas a filas antiguas no representan su fecha histórica real de creación. Para desplegar con datos importantes, el siguiente trabajo de persistencia es sustituir synchronize por migraciones revisables. Esta base de aprendizaje no se presenta como una configuración terminada para producción.

## Comprobación

- npm test -- --runInBand: autorización del servicio y validación de DTOs.
- npm run test:e2e -- --runInBand: HTTP con JWT, Passport, bcrypt y pipes reales; repositorios y PostService sustituidos en estas pruebas HTTP.
- npx tsc --noEmit --incremental false: comprobación de tipos.

Las pruebas automatizadas no verifican PostgreSQL. Para comprobar persistencia: registrar dos usuarios, crear una publicación con el primero, consultarla con el segundo, comprobar 403 al editar/eliminar con el segundo, editar con el primero, eliminar con el primero y comprobar 404 al consultarla de nuevo.

## Pendientes deliberados

Recuperación de contraseña (entrega del enlace, token temporal de un solo uso y política de sesiones), verificación de email, limitación de intentos, refresh/logout con revocación, subastas, ofertas, concurrencia e idempotencia. No se agregaron módulos ni proveedores externos para anticipar estas funciones.
