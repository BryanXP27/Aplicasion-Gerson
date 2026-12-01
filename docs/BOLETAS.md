# Boletas, IGV y cobro

## Regla de precios

Los precios de `productos.precio_produc` son **precios de venta al público con IGV incluido**. El total del pedido es la suma de los subtotales de sus líneas y es el monto que se cobra.

El comprobante no suma IGV sobre ese total: lo desglosa.

```text
subtotal = total / 1.18
igv      = total - subtotal
total    = total
```

La lógica vive en `lib/shared/money.ts` (`desglosarIGV`) y se usa tanto en el servidor como en `components/boleta-ticket.tsx`, para que no existan dos cálculos distintos.

Ejemplo: un pedido de S/ 118.00 muestra:

| Concepto | Monto |
|---|---:|
| Subtotal | S/ 100.00 |
| IGV (18 %) | S/ 18.00 |
| Total | S/ 118.00 |

## Precios y totales en el servidor

- En pedidos de catálogo, el servidor lee `precio_produc` de la base de datos y **ignora** el `precioUnitario` que envíe el cliente.
- En productos personalizados (`productoId` con prefijo `otro_`), el precio es manual, pero se valida: debe ser positivo y no superar S/ 9,999.
- Los subtotales se calculan con redondeo a dos decimales (`computeSubtotal`).
- El total se calcula sumando los subtotales guardados (`computeTotal`).

## Cobro

Existe un único endpoint de pago: `POST /api/pagos/[id]`.

Reglas:

1. Solo usuarios con rol Admin o Cajero.
2. El pedido debe existir y estar en estado `SERVIDO`.
3. Un pedido ya `PAGADO` no se puede cobrar de nuevo (HTTP 409).
4. El monto se obtiene de los subtotales de la base; si el cliente envía un total distinto, se rechaza.
5. La actualización del pedido, la liberación de la mesa y el ingreso en finanzas ocurren en una sola transacción.
6. La condición de estado en la actualización evita un doble cobro si dos cajas pagan a la vez.
7. El ingreso se registra con categoría `Ventas`, consistente con el dashboard y finanzas.

El endpoint duplicado `POST /api/pedidos/[id]/pagar` fue eliminado.

## Comprobante

`components/boleta-ticket.tsx` imprime en formato de 80 mm:

- Datos de la empresa y del cliente.
- Pedido, mesa y mesero.
- Detalle por producto (descripción, cantidad, subtotal).
- Subtotal, IGV y total.
- Método de pago.

El botón abre una ventana de impresión; si el navegador bloquea ventanas emergentes, hay que permitirlas.

## Pruebas

- `__tests__/money.test.ts`: redondeo, subtotales y desglose de IGV.
- `__tests__/pagos.test.ts`: total desde la base, rechazo de pedidos no servidos, doble cobro y total manipulado.
- `__tests__/pedidos.test.ts`: el precio del cliente no reemplaza al del catálogo.
