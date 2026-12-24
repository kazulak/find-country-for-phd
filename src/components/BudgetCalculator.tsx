import React, { useState, useEffect, useMemo } from 'react';
import { countries } from '../data/countries';

export default function BudgetCalculator() {
  const [selectedCountryId, setSelectedCountryId] = useState(countries[0].id);
  const [citizenship, setCitizenship] = useState<'eu' | 'noneu'>('eu');
  const [selectedCityName, setSelectedCityName] = useState('Typical (midpoint)');

  // Sliders State
  const [stipend, setStipend] = useState(0);
  const [payStep, setPayStep] = useState(0);
  const [savings, setSavings] = useState(0);
  const [living, setLiving] = useState(0);
  const [tuition, setTuition] = useState(0);
  const [feeMode, setFeeMode] = useState<'funded' | 'list'>('funded');
  const [other, setOther] = useState(200);

  const country = useMemo(() => {
    return countries.find((c) => c.id === selectedCountryId) || countries[0];
  }, [selectedCountryId]);

  // Living-cost presets: all three come from the sourced range
  const availableCities = useMemo(() => {
    return [
      { name: 'Typical (midpoint)', costOfLiving: country.costOfLiving },
      { name: 'Cheaper university city', costOfLiving: country.costOfLivingLow },
      { name: 'Most expensive university city', costOfLiving: country.costOfLivingHigh },
    ];
  }, [country]);

  // Load defaults when country or citizenship changes
  useEffect(() => {
    const isEU = citizenship === 'eu';
    // The pay figure is for a funded position, so start with what a funded candidate pays.
    const defaultTuition = isEU ? country.fundedFeesEU : country.fundedFeesNonEU;
    setFeeMode('funded');

    setStipend(country.netIncome);
    setPayStep(0);
    
    // Default to the typical (midpoint) living cost
    setSelectedCityName('Typical (midpoint)');
    const defaultCityCost = availableCities.find(c => c.name === 'Typical (midpoint)')?.costOfLiving ?? country.costOfLiving;
    setLiving(defaultCityCost);
    
    setTuition(defaultTuition);
    setSavings(0);
    setOther(200);
  }, [country, citizenship, availableCities]);

  // City dropdown selection handler
  const handleCityChange = (cityName: string) => {
    setSelectedCityName(cityName);
    const city = availableCities.find(c => c.name === cityName);
    if (city) {
      setLiving(city.costOfLiving);
    }
  };

  // Slider adjustment updates city dropdown selection to "Custom" if it doesn't match any preset
  const handleLivingSliderChange = (val: number) => {
    setLiving(val);
    const matchingCity = availableCities.find(c => c.costOfLiving === val);
    if (matchingCity) {
      setSelectedCityName(matchingCity.name);
    } else {
      setSelectedCityName('Custom');
    }
  };

  const dropdownOptions = useMemo(() => {
    const options = [...availableCities];
    if (selectedCityName === 'Custom') {
      options.push({ name: 'Custom (User Adjusted)', costOfLiving: living });
    }
    return options;
  }, [availableCities, selectedCityName, living]);

  // Calculations
  const listFee = citizenship === 'eu' ? country.tuitionFeesEU : country.tuitionFeesNonEU;
  const fundedFee = citizenship === 'eu' ? country.fundedFeesEU : country.fundedFeesNonEU;
  const tuitionMax = Math.max(20000, Math.ceil(listFee / 5000) * 5000);
  const handleFeeMode = (mode: 'funded' | 'list') => {
    setFeeMode(mode);
    setTuition(mode === 'funded' ? fundedFee : listFee);
  };
  const tuitionMonthly = Math.round(tuition / 12);
  const totalInflow = stipend + savings;
  const totalOutflow = living + tuitionMonthly + other;
  const netBalance = totalInflow - totalOutflow;

  const consumptionPercent = totalInflow > 0 ? Math.round((totalOutflow / totalInflow) * 100) : 100;

  // Visualizer bar details
  let barColorClass = 'fill-success';
  if (consumptionPercent > 100) {
    barColorClass = 'fill-danger';
  } else if (consumptionPercent > 80) {
    barColorClass = 'fill-warning';
  }

  // Balance status card details
  let balanceCardClass = 'state-sustainable';
  let balanceLabel = 'Sustainable';
  let badgeClass = 'badge badge-success';

  if (netBalance > 400) {
    balanceCardClass = 'state-sustainable';
    balanceLabel = 'Sustainable';
    badgeClass = 'badge badge-success';
  } else if (netBalance >= 0) {
    balanceCardClass = 'state-tight';
    balanceLabel = 'Tight Budget';
    badgeClass = 'badge badge-warning';
  } else {
    balanceCardClass = 'state-deficit';
    balanceLabel = 'Deficit';
    badgeClass = 'badge badge-danger';
  }

  return (
    <div className="calculator-panel glass">
      <div className="calc-grid">
        {/* Input Section */}
        <div className="calc-inputs">
          <h2 className="calc-title">Affordability & Budget Calculator</h2>
          <p className="calc-subtitle">
            Simulate your PhD budget in real-time. Select a country to load average data, then customize your expenses and income.
          </p>

          {/* Country & Citizenship Selection */}
          <div className="input-row-grid">
            <div className="form-group">
              <label htmlFor="calc-country-select" className="control-label">Select Country</label>
              <select
                id="calc-country-select"
                className="form-select"
                value={selectedCountryId}
                onChange={(e) => setSelectedCountryId(e.target.value)}
              >
                {countries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="calc-citizenship" className="control-label">Your Citizenship</label>
              <select
                id="calc-citizenship"
                className="form-select"
                value={citizenship}
                onChange={(e) => setCitizenship(e.target.value as 'eu' | 'noneu')}
              >
                <option value="eu">EU / EEA Citizen</option>
                <option value="noneu">Non-EU / International</option>
              </select>
            </div>
          </div>

          {/* Financial Inflows */}
          <div className="calc-section-divider">Income & Inflows</div>

          {country.payScale.length > 1 && (
            <div className="form-group">
              <label htmlFor="calc-pay-step" className="control-label">Pay Level</label>
              <select
                id="calc-pay-step"
                value={payStep}
                onChange={(e) => {
                  const index = Number(e.target.value);
                  setPayStep(index);
                  setStipend(country.payScale[index].netMonthly);
                }}
                className="form-select"
              >
                {country.payScale.map((step, index) => (
                  <option key={step.label} value={index}>
                    {step.label} (~€{step.netMonthly.toLocaleString()} net/mo)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group">
            <div className="slider-label-row">
              <label htmlFor="input-stipend" className="control-label">Monthly Net Stipend/Salary</label>
              <span className="slider-display-val">€{stipend.toLocaleString()}</span>
            </div>
            <input
              type="range"
              id="input-stipend"
              min="0"
              max="6000"
              step="50"
              value={stipend}
              onChange={(e) => setStipend(Number(e.target.value))}
              className="calc-slider"
            />
            <span className="slider-hint">Pre-filled with the first-year estimate; pick a pay level above or adjust.</span>
          </div>

          <div className="form-group">
            <div className="slider-label-row">
              <label htmlFor="input-savings" className="control-label">Additional Monthly Support</label>
              <span className="slider-display-val">€{savings.toLocaleString()}</span>
            </div>
            <input
              type="range"
              id="input-savings"
              min="0"
              max="2000"
              step="50"
              value={savings}
              onChange={(e) => setSavings(Number(e.target.value))}
              className="calc-slider"
            />
            <span className="slider-hint">Savings, family support, or second jobs.</span>
          </div>

          {/* Financial Outflows */}
          <div className="calc-section-divider">Expenses & Outflows</div>

          {/* City Selection */}
          <div className="form-group">
            <label htmlFor="calc-city-select" className="control-label">City Type</label>
            <select
              id="calc-city-select"
              className="form-select"
              value={selectedCityName === 'Custom' ? 'Custom (User Adjusted)' : selectedCityName}
              onChange={(e) => {
                if (e.target.value === 'Custom (User Adjusted)') {
                  setSelectedCityName('Custom');
                } else {
                  handleCityChange(e.target.value);
                }
              }}
            >
              {dropdownOptions.map((city) => (
                <option key={city.name} value={city.name}>
                  {city.name} (~€{city.costOfLiving.toLocaleString()}/mo)
                </option>
              ))}
            </select>
            <span className="slider-hint">From the sourced range for this country; adjust below for your city.</span>
          </div>

          <div className="form-group">
            <div className="slider-label-row">
              <label htmlFor="input-living" className="control-label">Estimated Living Cost (Rent + Food)</label>
              <span className="slider-display-val">€{living.toLocaleString()}</span>
            </div>
            <input
              type="range"
              id="input-living"
              min="300"
              max="3500"
              step="50"
              value={living}
              onChange={(e) => handleLivingSliderChange(Number(e.target.value))}
              className="calc-slider"
            />
            <span className="slider-hint">Basic local student expenses. Can override manually.</span>
          </div>

          {listFee !== fundedFee && (
            <div className="form-group">
              <label htmlFor="calc-fee-mode" className="control-label">Who Pays the Fees?</label>
              <select
                id="calc-fee-mode"
                className="form-select"
                value={feeMode}
                onChange={(e) => handleFeeMode(e.target.value as 'funded' | 'list')}
              >
                <option value="funded">Funded position (you pay €{fundedFee.toLocaleString()}/yr)</option>
                <option value="list">You pay the list price (€{listFee.toLocaleString()}/yr)</option>
              </select>
              <span className="slider-hint">{country.fundedFeesBasis}</span>
            </div>
          )}

          <div className="form-group">
            <div className="slider-label-row">
              <label htmlFor="input-tuition" className="control-label">Tuition Fees (Yearly)</label>
              <span className="slider-display-val">€{tuition.toLocaleString()}</span>
            </div>
            <input
              type="range"
              id="input-tuition"
              min="0"
              max={tuitionMax}
              step="250"
              value={tuition}
              onChange={(e) => setTuition(Number(e.target.value))}
              className="calc-slider"
            />
            <span className="slider-hint">
              Automatically calculated monthly:{' '}
              <strong className="text-glow-secondary">€{tuitionMonthly.toLocaleString()}/mo</strong>
            </span>
          </div>

          <div className="form-group">
            <div className="slider-label-row">
              <label htmlFor="input-other" className="control-label">Other Expenses (Insurance, Leisure)</label>
              <span className="slider-display-val">€{other.toLocaleString()}</span>
            </div>
            <input
              type="range"
              id="input-other"
              min="0"
              max="1500"
              step="50"
              value={other}
              onChange={(e) => setOther(Number(e.target.value))}
              className="calc-slider"
            />
            <span className="slider-hint">Gym, subscriptions, health cover.</span>
          </div>
        </div>

        {/* Results Section */}
        <div className="calc-results glass">
          <div className="results-sticky">
            <h3 className="results-title">Monthly Balance Sheet</h3>

            {/* Status Indicator Card */}
            <div className={`balance-card ${balanceCardClass}`} id="balance-status-card">
              <span className="balance-title">Net Balance</span>
              <span className="balance-val" id="results-net-balance">
                {netBalance >= 0 ? `€${netBalance.toLocaleString()}` : `-€${Math.abs(netBalance).toLocaleString()}`}
              </span>
              <span className={badgeClass} id="balance-badge">
                {balanceLabel}
              </span>
            </div>

            <div className="breakdown-list">
              <div className="breakdown-item text-success">
                <span>Total Inflow</span>
                <span id="lbl-total-inflow">+€{totalInflow.toLocaleString()}</span>
              </div>
              <div className="breakdown-item text-danger">
                <span>Total Outflow</span>
                <span id="lbl-total-outflow">-€{totalOutflow.toLocaleString()}</span>
              </div>
            </div>

            {/* Budget Visualizer */}
            <div className="visualizer-wrapper">
              <div className="visualizer-label-row">
                <span>Budget Consumption</span>
                <span id="visualizer-pct">{consumptionPercent}%</span>
              </div>
              <div className="progress-bar-bg">
                <div
                  className={`progress-bar-fill ${barColorClass}`}
                  id="visualizer-bar"
                  style={{ width: `${Math.min(consumptionPercent, 100)}%` }}
                ></div>
              </div>
            </div>

            {/* Warning Panel */}
            <div className="calculator-warnings" id="calc-warnings-panel">
              {netBalance < 0 && (
                <div className="alert-box alert-box-danger">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, marginTop: '2px' }}><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
                  <div>
                    <strong>Negative Monthly Cashflow!</strong> Your expenses exceed your funding. You must secure additional scholarships or family support to cover the difference of €{Math.abs(netBalance).toLocaleString()}/month.
                  </div>
                </div>
              )}

              {country.priceLevel === 'Very high' && (
                <div className="alert-box alert-box-danger">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, marginTop: '2px' }}><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
                  <div>
                    <strong>Expensive country:</strong> prices in {country.name} are well above the EU average (index {country.priceIndex}). Big-city rents can be higher still, so leave yourself a buffer.
                  </div>
                </div>
              )}

              {country.priceLevel === 'High' && (
                <div className="alert-box alert-box-warning">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, marginTop: '2px' }}><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
                  <div>
                    <strong>Above-average prices:</strong> popular university cities fill up fast. Start the flat hunt early.
                  </div>
                </div>
              )}

              {country.warnings.map((warn, index) => (
                <div key={index} className="alert-box alert-box-info">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, marginTop: '2px' }}><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></svg>
                  <div>
                    <strong>Notice:</strong> {warn}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
