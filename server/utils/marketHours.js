const moment = require('moment-timezone');

// Simple list of US Market Holidays for 2024-2026
// Format: YYYY-MM-DD
const HOLIDAYS = [
    '2024-01-01', '2024-01-15', '2024-02-19', '2024-03-29', '2024-05-27', '2024-06-19', '2024-07-04', '2024-09-02', '2024-11-28', '2024-12-25',
    '2025-01-01', '2025-01-20', '2025-02-17', '2025-04-18', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-11-27', '2025-12-25',
    '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25'
];

const isHoliday = (date) => {
    const dateStr = date.toISOString().split('T')[0];
    return HOLIDAYS.includes(dateStr);
};

const isWeekend = (date) => {
    const day = date.getDay();
    return day === 0 || day === 6; // 0 = Sun, 6 = Sat
};

const isTradingDay = (date) => {
    return !isWeekend(date) && !isHoliday(date);
};

const getLastTradingDay = (date) => {
    let d = new Date(date);
    // If today is a trading day and market hasn't closed yet (or we just want "today" if it is a trading day), return it.
    // But usually "last trading day" implies the last COMPLETED one if we are on a weekend.
    // If we are on a weekend, go back.
    // If we are on a holiday, go back.
    
    // Start checking from the given date. If it's not a trading day, go back 1 day and check again.
    while (!isTradingDay(d)) {
        d.setDate(d.getDate() - 1);
    }
    return d;
};

const isMarketOpen = () => {
    const now = moment().tz('America/New_York');
    const date = now.toDate();
    
    if (!isTradingDay(date)) return false;

    const hour = now.hour();
    const minute = now.minute();

    // Time check (9:30 AM - 4:00 PM)
    const timeInMinutes = hour * 60 + minute;
    const marketOpen = 9 * 60 + 30; // 570
    const marketClose = 16 * 60;    // 960

    return timeInMinutes >= marketOpen && timeInMinutes < marketClose;
};

module.exports = { isMarketOpen, isTradingDay, getLastTradingDay, isHoliday, isWeekend };
