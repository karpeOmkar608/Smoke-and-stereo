import { NextResponse } from 'next/server';
import { customerOrder } from '@/lib/order-access';
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const data = await customerOrder(id, new URL(request.url).searchParams.get('token'));
    if (!data) return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    return NextResponse.json(data, {
      headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
    });
  } catch {
    return NextResponse.json({ error: 'Orders unavailable' }, { status: 503 });
  }
}
