import { NextResponse } from 'next/server';
import { getAllAssets } from '@/lib/db/queries';

export async function GET() {
  try {
    const assets = getAllAssets();
    return NextResponse.json({ success: true, data: assets });
  } catch (error: any) {
    console.error('[API /api/assets] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch assets' },
      { status: 500 }
    );
  }
}
