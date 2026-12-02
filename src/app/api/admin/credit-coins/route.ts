import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Verify authenticated user
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Avtorizatsiyadan o'tilmagan" }, { status: 401 });
    }

    // Verify caller has admin/staff role
    const { data: callerProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!callerProfile || !['admin', 'staff', 'superadmin'].includes(callerProfile.role)) {
      return NextResponse.json({ error: "Ruxsat berilmagan (Faqat adminlar uchun)" }, { status: 403 });
    }

    const body = await request.json();
    const { studentId, coinsToAdd, orderId, status } = body;

    if (
      !studentId ||
      typeof coinsToAdd !== 'number' ||
      !Number.isFinite(coinsToAdd) ||
      coinsToAdd <= 0 ||
      coinsToAdd > 1_000_000
    ) {
      return NextResponse.json({ error: 'studentId and valid positive coinsToAdd required' }, { status: 400 });
    }
    const safeCoins = Math.round(coinsToAdd);

    // 0. If approving an existing shop_orders purchase, atomically claim it while pending (prevents double credit)
    if (orderId) {
      const { data: claimedOrder, error: claimErr } = await supabase
        .from('shop_orders')
        .update({ status: status || 'delivered' })
        .eq('id', orderId)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle();

      if (claimErr) {
        return NextResponse.json({ error: claimErr.message }, { status: 500 });
      }
      if (!claimedOrder) {
        return NextResponse.json(
          { error: "Bu buyurtma allaqachon ko'rib chiqilgan yoki bekor qilingan" },
          { status: 409 }
        );
      }
    }

    // 1. Fetch student current profile
    const { data: profile, error: pErr } = await supabase
      .from('profiles')
      .select('id, full_name, coins')
      .eq('id', studentId)
      .single();

    if (pErr || !profile) {
      return NextResponse.json({ error: 'Talaba profili topilmadi' }, { status: 404 });
    }

    // 2. Atomic update of coins via Postgres RPC or fallback
    let newBalance = (profile.coins || 0) + safeCoins;
    const { data: rpcBalance, error: rpcErr } = await supabase.rpc('increment_student_coins', {
      p_student_id: studentId,
      p_amount: safeCoins,
    });

    if (!rpcErr && typeof rpcBalance === 'number') {
      newBalance = rpcBalance;
    } else {
      const { error: uErr } = await supabase
        .from('profiles')
        .update({ coins: newBalance, updated_at: new Date().toISOString() })
        .eq('id', studentId);

      if (uErr) {
        if (orderId) {
          await supabase.from('shop_orders').update({ status: 'pending' }).eq('id', orderId);
        }
        console.error('[Credit Coins API] DB update error:', uErr);
        return NextResponse.json({ error: uErr.message }, { status: 500 });
      }
    }

    // 3. Record bonus transaction when not tied to an existing order
    if (!orderId) {
      await supabase.from('shop_orders').insert({
        student_id: studentId,
        coins_spent: 0,
        status: 'delivered',
        notes: body.reason ? `Bonus (${body.reason}): +${safeCoins} coin` : `Bonus: +${safeCoins} coin`
      });
    }

    // 4. Send in-app notification to student (type satisfies CHECK constraint)
    try {
      await supabase.from('notifications').insert({
        user_id: studentId,
        title: "Coin balansingiz to'ldirildi!",
        message: `Hisobingizga ${safeCoins} coin muvaffaqiyatli qo'shildi. Yangi balansingiz: ${newBalance} coin.`,
        type: 'success',
        is_read: false
      });
    } catch (nErr) {
      console.log('Notification skipped:', nErr);
    }

    return NextResponse.json({
      success: true,
      newBalance,
      coinsAdded: safeCoins,
      studentName: profile.full_name
    });
  } catch (error: any) {
    console.error('[Credit Coins API] Fatal error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
