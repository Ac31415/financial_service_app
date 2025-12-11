import React, { useState, useEffect, useMemo } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceArea } from 'recharts';
import api from '../utils/api';

const PortfolioHistoryChart = () => {
  const [data, setData] = useState([]);
  const [range, setRange] = useState('1D');
  const [loading, setLoading] = useState(false);
  const [color, setColor] = useState('#00C805'); // Default green
  const [xDomain, setXDomain] = useState(['auto', 'auto']);
  const [refAreas, setRefAreas] = useState([]);
  const [hoveredRegion, setHoveredRegion] = useState(null);
  const [marketTimes, setMarketTimes] = useState({ open: 0, close: 0 });

  const ranges = ['1D', '1W', '1M', '3M', 'YTD', '1Y', 'ALL'];

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/portfolio/history?range=${range}`);
      
      const formattedData = res.data.map(item => ({
        ...item,
        time: new Date(item.time).getTime()
      }));

      setData(formattedData);
      
      // Determine color based on return (first vs last)
      if (formattedData.length > 0) {
          const start = formattedData[0].value;
          const end = formattedData[formattedData.length - 1].value;
          setColor(end >= start ? '#00C805' : '#FF5000');
      }
    } catch (err) {
      console.error("Error fetching history", err);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (range === '1D' && data.length > 0) {
        // Determine the date from the data
        const firstPointDate = new Date(data[0].time);
        
        // Set domain to 9:30 AM - 4:00 PM of that day by default
        const start = new Date(firstPointDate);
        start.setHours(9, 30, 0, 0);
        
        const end = new Date(firstPointDate);
        end.setHours(16, 0, 0, 0);

        // If data extends beyond standard hours, expand the domain
        const dataStart = data[0].time;
        const dataEnd = data[data.length - 1].time;

        if (dataStart < start.getTime()) {
            start.setTime(dataStart);
        }
        if (dataEnd > end.getTime()) {
            end.setTime(dataEnd);
        }

        setXDomain([start.getTime(), end.getTime()]);

        // Calculate Reference Areas
        const areas = [];
        
        // Pre-market: Start of chart -> 9:30 AM
        const marketOpen = new Date(firstPointDate);
        marketOpen.setHours(9, 30, 0, 0);
        if (start.getTime() < marketOpen.getTime()) {
            areas.push({
                x1: start.getTime(),
                x2: marketOpen.getTime(),
                label: "Pre-Market"
            });
        }

        // After-hours: 4:00 PM -> End of chart
        const marketClose = new Date(firstPointDate);
        marketClose.setHours(16, 0, 0, 0);
        if (end.getTime() > marketClose.getTime()) {
            areas.push({
                x1: marketClose.getTime(),
                x2: end.getTime(),
                label: "After-Hours"
            });
        }
        setRefAreas(areas);
        setMarketTimes({ open: marketOpen.getTime(), close: marketClose.getTime() });

    } else if (range !== '1D') {
        setXDomain(['auto', 'auto']);
        setRefAreas([]);
        setMarketTimes({ open: 0, close: 0 });
    }
  }, [range, data]);

  useEffect(() => {
    fetchData();

    // Refresh every 5 minutes
    const interval = setInterval(() => {
        fetchData();
    }, 5 * 60 * 1000);

    return () => clearInterval(interval);
    // eslint-disable-next-line
  }, [range]);

  const handleMouseMove = (e) => {
    if (range !== '1D' || !e.activeLabel) {
        setHoveredRegion(null);
        return;
    }
    const time = e.activeLabel;
    if (time < marketTimes.open) setHoveredRegion('Pre-Market');
    else if (time > marketTimes.close) setHoveredRegion('After-Hours');
    else setHoveredRegion('Market Open');
  };

  const handleMouseLeave = () => {
    setHoveredRegion(null);
  };

  const getGradientStops = () => {
    if (!hoveredRegion || range !== '1D' || !xDomain[0] || typeof xDomain[0] !== 'number') {
        return <stop offset="0%" stopColor={color} stopOpacity={1} />;
    }

    const start = xDomain[0];
    const end = xDomain[1];
    const duration = end - start;
    
    if (duration <= 0) return <stop offset="0%" stopColor={color} stopOpacity={1} />;

    const openPct = ((marketTimes.open - start) / duration) * 100;
    const closePct = ((marketTimes.close - start) / duration) * 100;

    const o = Math.max(0, Math.min(100, openPct));
    const c = Math.max(0, Math.min(100, closePct));

    if (hoveredRegion === 'Pre-Market') {
        return (
            <>
                <stop offset={`${o}%`} stopColor={color} stopOpacity={1} />
                <stop offset={`${o}%`} stopColor={color} stopOpacity={0.3} />
            </>
        );
    } else if (hoveredRegion === 'Market Open') {
        return (
            <>
                <stop offset={`${o}%`} stopColor={color} stopOpacity={0.3} />
                <stop offset={`${o}%`} stopColor={color} stopOpacity={1} />
                <stop offset={`${c}%`} stopColor={color} stopOpacity={1} />
                <stop offset={`${c}%`} stopColor={color} stopOpacity={0.3} />
            </>
        );
    } else if (hoveredRegion === 'After-Hours') {
        return (
            <>
                <stop offset={`${c}%`} stopColor={color} stopOpacity={0.3} />
                <stop offset={`${c}%`} stopColor={color} stopOpacity={1} />
            </>
        );
    }
    return <stop offset="0%" stopColor={color} stopOpacity={1} />;
  };

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      let regionLabel = '';
      if (range === '1D') {
          if (label < marketTimes.open) regionLabel = 'Pre-Market';
          else if (label > marketTimes.close) regionLabel = 'After-Hours';
          else regionLabel = 'Market Open';
      }

      return (
        <div className="custom-tooltip" style={{ backgroundColor: '#fff', padding: '10px', border: '1px solid #ccc' }}>
          <p className="label">{`${new Date(label).toLocaleString()}`}</p>
          {regionLabel && <p className="region" style={{ fontSize: '0.8em', color: '#666' }}>{regionLabel}</p>}
          <p className="intro" style={{ color: color }}>{`$${payload[0].value.toFixed(2)}`}</p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="dashboard-card">
      <h3>Portfolio Value</h3>
      <div style={{ height: 300, width: '100%' }}>
        {loading && data.length === 0 ? (
            <p>Loading chart...</p>
        ) : (
            <ResponsiveContainer width="100%" height="100%">
            <AreaChart 
                data={data}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
            >
                <defs>
                <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={color} stopOpacity={0.8}/>
                    <stop offset="95%" stopColor={color} stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="strokeGradient" x1="0" y1="0" x2="1" y2="0">
                    {getGradientStops()}
                </linearGradient>
                </defs>
                <XAxis 
                    dataKey="time" 
                    hide={true} 
                    domain={xDomain}
                    type={range === '1D' ? "number" : "category"}
                    scale={range === '1D' ? "time" : "auto"}
                />
                <YAxis 
                    domain={['auto', 'auto']} 
                    hide={true} 
                />
                <Tooltip content={<CustomTooltip />} />
                {refAreas.map((area, index) => (
                    <ReferenceArea 
                        key={index} 
                        x1={area.x1} 
                        x2={area.x2} 
                        fill="#eee" 
                        fillOpacity={0.5} 
                    />
                ))}
                <Area 
                    type="monotone" 
                    dataKey="value" 
                    stroke="url(#strokeGradient)" 
                    fillOpacity={1} 
                    fill="url(#colorValue)" 
                    strokeWidth={2}
                />
            </AreaChart>
            </ResponsiveContainer>
        )}
      </div>
      <div className="chart-controls" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1rem' }}>
        {ranges.map(r => (
            <button 
                key={r} 
                onClick={() => setRange(r)}
                style={{
                    background: 'none',
                    border: 'none',
                    fontWeight: range === r ? 'bold' : 'normal',
                    color: range === r ? color : '#666',
                    cursor: 'pointer',
                    padding: '5px 10px'
                }}
            >
                {r}
            </button>
        ))}
      </div>
    </div>
  );
};

export default PortfolioHistoryChart;
