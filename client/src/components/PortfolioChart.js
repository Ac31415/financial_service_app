import React from 'react';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const PortfolioChart = ({ portfolio }) => {
  if (!portfolio || portfolio.length === 0) {
      return <p>No data to display</p>;
  }

  const data = portfolio.map(item => {
    const val = item.currentValue || (item.quantity * item.averagePrice);
    return {
      name: item.symbol,
      value: parseFloat(val.toFixed(2))
    };
  }).filter(item => item.value > 0);

  if (data.length === 0) {
      return <p>No valid value data to display</p>;
  }

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];

  return (
    <div style={{ width: '100%', height: 300, minHeight: 300 }}>
        <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                labelLine={false}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
                isAnimationActive={false}
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => `$${value.toFixed(2)}`} />
              <Legend />
            </PieChart>
        </ResponsiveContainer>
    </div>
  );
};

export default PortfolioChart;
