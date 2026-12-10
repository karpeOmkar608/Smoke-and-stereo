import { NextResponse } from 'next/server';
import { getCatalog } from '@/lib/catalog';

const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  try {
    return NextResponse.json({ products: await getCatalog() }, { headers });
  } catch {
    return NextResponse.json(
      { products: [], error: 'The catalogue is not available yet.' },
      { status: 503, headers },
    );
  }
}
