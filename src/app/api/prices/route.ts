import { NextRequest, NextResponse } from 'next/server';
import { getPrices, getAvailableDateRange, getIngestState } from '@/lib/db/queries';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const ticker = searchParams.get('ticker');
    const start = searchParams.get('start');
    const end = searchParams.get('end');

    if (!ticker) {
      return NextResponse.json(
        { success: false, error: 'Missing ticker parameter' },
        { status: 400 }
      );
    }

    if (!start || !end) {
      return NextResponse.json(
        { success: false, error: 'Missing start or end date' },
        { status: 400 }
      );
    }

    // Get available date range
    const range = getAvailableDateRange(ticker);
    const state = getIngestState(ticker);

    // Fetch prices
    const prices = getPrices(ticker, start, end);

    // Format response
    const data = prices.map((p) => ({
      date: p.date,
      adj_close: p.adj_close,
    }));

    return NextResponse.json({
      success: true,
      data,
      meta: {
        ticker,
        available_start: range.min,
        available_end: range.max,
        is_backfilling: state?.status === 'backfilling' || (state?.backfill_cursor !== null && state?.status !== 'ok'),
        backfill_cursor: state?.backfill_cursor,
        status: state?.status,
      },
    });
  } catch (error: any) {
    console.error('[API /api/prices] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch prices' },
      { status: 500 }
    );
  }
}
