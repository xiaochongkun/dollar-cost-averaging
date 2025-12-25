import { NextRequest, NextResponse } from 'next/server';
import { backfillAllAssets, backfillSingleAsset } from '@/lib/ingest/backfill';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const ticker = body.ticker;

    let results;

    if (ticker) {
      // Backfill single asset
      const result = await backfillSingleAsset(ticker);
      results = [result];
    } else {
      // Backfill all assets
      results = await backfillAllAssets();
    }

    const allSuccess = results.every((r) => r.success);

    return NextResponse.json({
      success: allSuccess,
      results,
      summary: {
        total: results.length,
        succeeded: results.filter((r) => r.success).length,
        failed: results.filter((r) => !r.success).length,
        totalRecords: results.reduce((sum, r) => sum + r.recordsAdded, 0),
      },
    });
  } catch (error: any) {
    console.error('[API /api/admin/backfill] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Backfill failed' },
      { status: 500 }
    );
  }
}
