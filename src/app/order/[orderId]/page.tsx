import OrderStatus from './OrderStatus';

/** Boards: Payment, Status, States. Customer looks this up via the link checkout gave them. */
export default function OrderStatusPage({ params }: { params: { orderId: string } }) {
  return <OrderStatus orderId={params.orderId} />;
}
