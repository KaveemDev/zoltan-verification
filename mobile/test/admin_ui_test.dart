import 'package:flutter_test/flutter_test.dart';
import 'package:zoltan_kiosk/admin/admin_ui.dart';

void main() {
  test('fmtDate formats ISO dates and passes through what it cannot parse', () {
    // Midday UTC keeps the same calendar day in every common time zone.
    expect(fmtDate('2026-11-23T12:00:00Z', time: false), '23 Nov 2026');
    expect(fmtDate('2026-11-23T12:00:00Z'), startsWith('23 Nov 2026, '));
    expect(fmtDate(null), '—');
    expect(fmtDate('soon'), 'soon');
  });

  test('fmtMoney uses Indian digit grouping', () {
    expect(fmtMoney('112500.00'), '1,12,500');
    expect(fmtMoney('45000'), '45,000');
    expect(fmtMoney('999.5'), '999.50');
    expect(fmtMoney('12345678.25'), '1,23,45,678.25');
    expect(fmtMoney(null), '—');
  });

  test('initials takes the first letters of up to two words', () {
    expect(initials('Ananya Iyer'), 'AI');
    expect(initials('  aisha  rao  khan '), 'AR');
    expect(initials('Priya'), 'P');
  });

  test('statusRank orders the signing funnel', () {
    expect(
      [
        for (final s in ['DRAFT', 'SENT', 'OPENED', 'VERIFIED', 'SIGNED', 'EXPIRED']) statusRank(s),
      ],
      [0, 1, 2, 3, 4, 0],
    );
  });
}
