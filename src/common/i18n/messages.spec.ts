import { describe, expect, it } from 'vitest';
import { t } from './messages.js';
import { parseAcceptLanguage, runWithLang } from './request-lang.context.js';

describe('i18n messages', () => {
  it('parses Accept-Language headers accurately', () => {
    expect(parseAcceptLanguage('vi')).toBe('vi');
    expect(parseAcceptLanguage('vi-VN,vi;q=0.9,en;q=0.8')).toBe('vi');
    expect(parseAcceptLanguage('en-US,en;q=0.9')).toBe('en');
    expect(parseAcceptLanguage(undefined)).toBe('en');
  });

  it('returns clear Vietnamese and English messages with parameter interpolation', () => {
    const viConflict = runWithLang('vi', () => t('ORDER_CAR_ALREADY_BOOKED'));
    const enConflict = runWithLang('en', () => t('ORDER_CAR_ALREADY_BOOKED'));

    expect(viConflict).toBe('Xe đã được đặt trong khoảng thời gian này. Vui lòng chọn ngày khác.');
    expect(enConflict).toBe(
      'This car is already booked for the selected dates. Please choose different dates.',
    );

    const viMinCoupon = runWithLang('vi', () => t('COUPON_MIN_ORDER_NOT_MET', { amount: 50 }));
    const enMinCoupon = runWithLang('en', () => t('COUPON_MIN_ORDER_NOT_MET', { amount: 50 }));

    expect(viMinCoupon).toBe('Đơn hàng cần đạt tối thiểu $50 để áp dụng mã giảm giá này.');
    expect(enMinCoupon).toBe('Minimum order amount for this coupon is $50.');
  });
});
