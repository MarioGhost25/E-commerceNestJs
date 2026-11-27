# Arquitectura de Módulos - E-commerce NestJS

## 1. Criterios para decidir cuándo separar módulos

### Criterio 1: Ciclo de vida independiente y despliegue diferenciado

**Por qué:** Si una entidad puede evolucionar, escalar o desplegarse de forma independiente (ej. microservicios futuros), merece su propio módulo desde el inicio. Separar demasiado tarde implica refactor costoso; separar demasiado pronto genera complejidad innecesaria.

**Cuándo separar:** La entidad tiene operaciones CRUD propias, múltiples endpoints y lógica de negocio que no depende íntimamente de otra entidad.

---

### Criterio 2: Múltiples consumidores externos

**Por qué:** Si varios módulos distintos necesitan importar y usar un servicio/entidad, ese componente debe ser un módulo independiente que exporte lo necesario. Mantenerlo dentro de otro módulo crea dependencias transitivas innecesarias y acoplamiento.

**Cuándo separar:** Más de dos módulos necesitan acceder a la misma entidad o servicio. Ejemplo: User es consumido por Auth, Orders, ShoppingCart, etc.

---

### Criterio 3: Dominio de negocio distinto

**Por qué:** Agrupar entidades del mismo dominio reduce la complejidad cognitiva y facilita el mantenimiento. Categoría y Producto viven en el dominio "Catálogo"; Usuario y Perfil en "Identidad".

**Cuándo mantener juntos:** Las entidades representan conceptos que siempre se usan juntos (Agregado en DDD) o uno es claramente un subconcepto del otro (Producto sin Categoría no tiene sentido en tu negocio).

---

### Criterio 4: Tamaño y responsabilidad del equipo

**Por qué:** En proyectos medianos, un módulo monolítico de 3000 líneas es más difícil de mantener que varios módulos de 200-400 líneas. La separación facilita ownership y code reviews.

**Cuándo separar:** Un módulo supera ~400 líneas de lógica de negocio, tiene más de 3 controladores, o múltiples servicios con responsabilidades claramente distintas.

---

### Criterio 5: Necesidad de reemplazo o mock en tests

**Por qué:** Si un componente se integra con sistemas externos (payments, email, etc.) o tiene lógica crítica que debe testearse en aislamiento, debe ser un módulo independiente para poder inyectar mocks fácilmente.

**Cuándo separar:** Integración con APIs externas, gateways de pago, servicios de notificación, brokers de mensajes.

---

## 2. Aplicación a casos específicos

### Producto y Categoría: **Juntos en módulo CatalogModule**

| Criterio | Aplicación |
|----------|------------|
| Ciclo de vida | Producto y Categoría evolucionan juntos; no hay caso de uso donde se desplieguen por separado |
| Consumidores | Ambos son consumidos principalmente por el mismo flujo: búsqueda, listado, filtros |
| Dominio | Mismo dominio: Catálogo de productos. Categoría es un atributo de clasificación de Producto |
| Tamaño | Inicialmente manejable; si crece, se puede extraer Category como submódulo |
| Reemplazo | No hay integración externa que requiera mock específico |

**Conclusión:** Un solo módulo `CatalogModule` con Product y Category. Category como entidad separada pero en el mismo módulo. Si más adelante tienes Variantes, SKUs, Inventario por almacén, también vivirían aquí hasta que el tamaño lo justifique.

---

### Usuario y Perfil: **Separados (UserModule + AuthModule)**

| Criterio | Aplicación |
|----------|------------|
| Ciclo de vida | Auth (JWT, login, refresh) puede tener ciclos de seguridad distintos; User es el modelo de datos |
| Consumidores | Auth es consumido por guards en toda la app; User es consumido por Orders, Cart, Profile, etc. |
| Dominio | Auth = autenticación/autorización; User = identidad y datos; Perfil = extensión de User |
| Tamaño | Mezclar Auth + User + Perfil en un solo módulo crece rápido y mezcla responsabilidades |
| Reemplazo | AuthStrategy debe poder mockearse en tests de otros módulos |

**Conclusión:** 
- `UserModule`: Entidad User, UserService (CRUD), exporta User/UserService para otros módulos
- `AuthModule`: Importa UserModule, maneja login, JWT, guards, estrategias
- `ProfileModule` (opcional): Extiende User con datos adicionales (avatar, direcciones, preferencias). Si es simple, puede vivir en UserModule como ProfileService. Si tiene su propia entidad Profile con lógica compleja, módulo separado.

---

### Carrito de compras: **Módulo independiente (ShoppingCartModule)**

| Criterio | Aplicación |
|----------|------------|
| Ciclo de vida | El carrito tiene flujos propios: agregar, actualizar cantidades, aplicar cupones, calcular totales |
| Consumidores | Consumido por: Checkout (Order), frontend, posiblemente por un servicio de "carritos abandonados" |
| Dominio | Dominio propio: Gestión de carrito previo a la compra |
| Tamaño | Tiene lógica de negocio significativa (validar stock, cálculos, persistencia temporal) |
| Reemplazo | Puede necesitar integración con Redis/session para carritos guest; eso justifica encapsulación |

**Conclusión:** Módulo independiente. Importa ProductModule (para validar existencia y precio) y UserModule (para carritos por usuario). Exporta ShoppingCartService para que OrderModule lo use al crear la orden.

---

### Pagos: **Módulo separado (PaymentModule)**

| Criterio | Aplicación |
|----------|------------|
| Ciclo de vida | Los pagos pueden cambiarse de proveedor (Stripe → PayPal) sin tocar Orders |
| Consumidores | OrderModule crea pagos; posiblemente webhooks consumidos por endpoints propios |
| Dominio | Dominio distinto: transacciones financieras, idempotencia, reconciliación |
| Tamaño | Gateways, webhooks, retry logic, métricas → crece rápido |
| Reemplazo | **Crítico:** Stripe/PayPal deben mockearse en tests. Módulo independiente permite inyectar PaymentGatewayMock |

**Conclusión:** Módulo independiente. Contiene PaymentService, PaymentGateway (interface), StripePaymentGateway (implementación), webhook handlers. OrderModule importa PaymentModule y delega la creación de intents/charges.

---

## 3. Estructura completa de módulos

```
src/
├── app.module.ts
├── main.ts
│
├── config/                    # Configuración (no es módulo Nest, es bootstrap)
│   ├── env.config.ts
│   ├── joi.validation.ts
│   └── index.ts
│
├── common/                    # SharedModule - utilidades compartidas
│   ├── common.module.ts
│   ├── decorators/
│   ├── filters/
│   ├── guards/
│   ├── interceptors/
│   └── pipes/
│
├── database/                  # DatabaseModule - configuración TypeORM
│   └── database.module.ts
│
│   ═══════════ CORE ═══════════
│
├── auth/
│   ├── auth.module.ts
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   ├── strategies/
│   ├── guards/
│   ├── decorators/
│   └── dto/
│   # Imports: UserModule, ConfigModule, JwtModule, PassportModule
│   # Exports: JwtModule, AuthGuard, GetUser decorator
│
├── user/
│   ├── user.module.ts
│   ├── user.service.ts
│   ├── entities/
│   │   └── user.entity.ts
│   └── dto/
│   # Imports: TypeOrmModule
│   # Exports: UserModule (TypeOrmModule.forFeature([User]), UserService)
│
├── role/                      # Opcional: si tienes RBAC
│   ├── role.module.ts
│   ├── entities/
│   │   └── role.entity.ts
│   └── ...
│   # Imports: UserModule
│   # Exports: RoleGuard, roles decorator
│
│   ═══════════ NEGOCIO ═══════════
│
├── catalog/                   # Producto + Categoría
│   ├── catalog.module.ts
│   ├── product/
│   │   ├── product.controller.ts
│   │   ├── product.service.ts
│   │   ├── entities/product.entity.ts
│   │   └── dto/
│   ├── category/
│   │   ├── category.controller.ts
│   │   ├── category.service.ts
│   │   ├── entities/category.entity.ts
│   │   └── dto/
│   └── dto/
│   # Imports: TypeOrmModule
│   # Exports: ProductService, CategoryService (para Order, Cart)
│
├── shopping-cart/
│   ├── shopping-cart.module.ts
│   ├── shopping-cart.controller.ts
│   ├── shopping-cart.service.ts
│   ├── entities/
│   │   └── cart-item.entity.ts  # O shopping-cart.entity.ts
│   └── dto/
│   # Imports: CatalogModule, UserModule
│   # Exports: ShoppingCartService
│
├── order/
│   ├── order.module.ts
│   ├── order.controller.ts
│   ├── order.service.ts
│   ├── entities/
│   │   ├── order.entity.ts
│   │   └── order-item.entity.ts
│   └── dto/
│   # Imports: ShoppingCartModule, UserModule, PaymentModule, CatalogModule
│   # Exports: OrderService (para notificaciones, analytics)
│
├── payment/
│   ├── payment.module.ts
│   ├── payment.controller.ts      # + webhooks
│   ├── payment.service.ts
│   ├── gateways/
│   │   ├── payment-gateway.interface.ts
│   │   └── stripe.gateway.ts
│   ├── entities/
│   │   └── payment.entity.ts
│   └── dto/
│   # Imports: ConfigModule, OrderModule (para actualizar estado)
│   # Exports: PaymentService
│
│   ═══════════ INFRAESTRUCTURA ═══════════
│
├── notification/             # Emails, push, etc.
│   ├── notification.module.ts
│   ├── services/
│   │   ├── email.service.ts
│   │   └── notification.interface.ts
│   └── templates/
│   # Imports: ConfigModule
│   # Exports: NotificationService
│
├── cache/                    # Redis para sesiones, carritos, rate limiting
│   ├── cache.module.ts
│   └── cache.service.ts
│   # Imports: ConfigModule
│   # Exports: CacheService
│
└── audit/                    # Log de cambios críticos (opcional)
    ├── audit.module.ts
    ├── audit.service.ts
    └── entities/audit-log.entity.ts
    # Imports: TypeOrmModule
    # Exports: AuditService (usado por otros módulos)
```

---

## 4. Módulos típicamente olvidados

| Módulo | Dónde encaja | Por qué |
|--------|--------------|---------|
| **NotificationModule** | Infraestructura | Emails de confirmación, recuperación de contraseña, carritos abandonados. Centralizar evita duplicar lógica de envío. |
| **CacheModule** | Infraestructura | Carritos guest en Redis, rate limiting, caché de productos populares. Importado por ShoppingCart, Auth (sesiones). |
| **AuditModule** | Infraestructura | Registrar quién cambió qué y cuándo (órdenes, precios, usuarios). Requerido por compliance en muchos ecommerce. |
| **ValidationModule** | Common | Pipes y validadores compartidos (slug único, email existente, etc.). Evita duplicar validaciones en DTOs. |
| **FileModule** | Infraestructura | Upload de imágenes de productos, avatares. Si usas S3/Cloudinary, debe encapsularse. |
| **Coupon/DiscountModule** | Negocio | Cupones, descuentos por categoría, promociones. Afecta a Cart y Order; mejor módulo propio. |
| **InventoryModule** | Negocio | Si el stock es complejo (múltiples almacenes, reservas). Puede vivir en Catalog al inicio. |
| **SearchModule** | Infraestructura | Si usas Elasticsearch/Meilisearch para búsqueda. CatalogModule lo consume. |

---

## 5. Ejemplos de código por decisión

### Por qué: User y Auth separados

**Cómo - UserModule:**

```typescript
// user/user.module.ts
@Module({
  imports: [TypeOrmModule.forFeature([User])],
  providers: [UserService],
  exports: [TypeOrmModule, UserService],  // AuthModule y otros lo necesitan
})
export class UserModule {}
```

**Cómo - AuthModule:**

```typescript
// auth/auth.module.ts
@Module({
  imports: [
    UserModule,           // Necesita UserService para validar login
    JwtModule.registerAsync({...}),
    PassportModule.register({ defaultStrategy: 'jwt' }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [JwtModule, PassportModule, AuthGuard],
})
export class AuthModule {}
```

---

### Por qué: Catalog agrupa Product y Category

**Cómo - CatalogModule:**

```typescript
// catalog/catalog.module.ts
@Module({
  imports: [
    TypeOrmModule.forFeature([Product, Category]),
  ],
  controllers: [ProductController, CategoryController],
  providers: [ProductService, CategoryService],
  exports: [ProductService, CategoryService],  // Cart y Order los usan
})
export class CatalogModule {}
```

---

### Por qué: PaymentModule con interface para gateways

**Cómo - PaymentModule con inyección de gateway:**

```typescript
// payment/gateways/payment-gateway.interface.ts
export interface PaymentGateway {
  createPaymentIntent(amount: number, currency: string, metadata: Record<string, string>): Promise<string>;
  verifyWebhook(payload: Buffer, signature: string): boolean;
}

// payment/payment.module.ts
@Module({
  imports: [TypeOrmModule.forFeature([Payment])],
  controllers: [PaymentController],
  providers: [
    PaymentService,
    {
      provide: 'PAYMENT_GATEWAY',
      useClass: StripePaymentGateway,  // Cambiar aquí sin tocar PaymentService
    },
  ],
  exports: [PaymentService],
})
export class PaymentModule {}
```

---

### Por qué: ShoppingCart importa Catalog y User

**Cómo - ShoppingCartModule:**

```typescript
// shopping-cart/shopping-cart.module.ts
@Module({
  imports: [
    TypeOrmModule.forFeature([ShoppingCart, CartItem]),
    CatalogModule,   // Para validar producto existe y tiene stock
    UserModule,      // Para asociar carrito a usuario (o guest)
  ],
  controllers: [ShoppingCartController],
  providers: [ShoppingCartService],
  exports: [ShoppingCartService],  // OrderModule lo usa al checkout
})
export class ShoppingCartModule {}
```

---

## 6. Resumen de dependencias entre módulos

```
                    ┌─────────────┐
                    │   Config    │
                    └──────┬──────┘
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
        ▼                  ▼                  ▼
┌───────────────┐  ┌───────────────┐  ┌───────────────┐
│    Database   │  │     Auth      │  │    Payment    │
└───────┬───────┘  └───────┬───────┘  └───────┬───────┘
        │                  │                  │
        │                  │                  │
        ▼                  ▼                  │
┌───────────────┐  ┌───────────────┐          │
│     User      │◄─┤     Auth      │          │
└───────┬───────┘  └───────────────┘          │
        │                                     │
        │         ┌───────────────┐            │
        │         │   Catalog     │            │
        │         └───────┬───────┘            │
        │                 │                    │
        │                 │                    │
        ▼                 ▼                    │
┌───────────────────────────────┐              │
│        ShoppingCart           │              │
└───────────────┬───────────────┘              │
                │                              │
                ▼                              │
        ┌───────────────┐                      │
        │     Order     │──────────────────────┘
        └───────────────┘
```

---

## Conclusión

- **Separar** cuando: múltiples consumidores, integración externa, dominio distinto, necesidad de mock.
- **Mantener junto** cuando: mismo dominio, siempre se usan juntos, ciclo de vida compartido.
- **Priorizar** en tu recorrido actual: extraer User de Auth, crear OrderModule, añadir NotificationModule y CacheModule cuando los necesites.

Con estos criterios puedes evaluar cualquier nueva entidad o funcionalidad de forma consistente.
