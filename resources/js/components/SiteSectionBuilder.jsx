import React, { useEffect, useState } from 'react';

import api from '@backend/api/axios';

const defaultColumn = () => ({ title: '', items: [] });
const defaultItem = (type = 'link') => {
  switch (type) {
    case 'icon': return { type: 'icon', icon: '', label: '', url: '' };
    case 'menu': return { type: 'menu', menu_id: '', label: 'Menu' };
    case 'button': return { type: 'button', label: '', url: '', icon: '', buttonStyle: 'filled', buttonColor: '#2563eb', target: '' };
    case 'text': return { type: 'text', label: '' };
    default: return { type: 'link', label: '', url: '', icon: '' };
  }
};
// Preset for SaaS-style header (Logo | Menu | Login/Free Trial)
const saasHeaderPreset = () => ({
  columns: [
    {
      title: '',
      items: [
        { type: 'icon', icon: 'Logo', label: 'Logo', url: '/', },
      ],
    },
    {
      title: '',
      items: [
        { type: 'menu', menu_id: '', label: 'Main Menu' },
      ],
    },
    {
      title: '',
      items: [
        { type: 'button', label: 'Login', url: '/login', icon: 'User', buttonStyle: 'outline', buttonColor: '#fff', target: '', },
        { type: 'button', label: 'Start Free Trial', url: '/signup', icon: '', buttonStyle: 'filled', buttonColor: '#2563eb', target: '', },
      ],
    },
  ],
  brand: { logo: '', name: '', address: '', phone: '', email: '' },
  style: { bg: '#fff', color: '#222' },
});

const SiteSectionBuilder = ({ type }) => {
  const [content, setContent] = useState({ columns: [], brand: {}, style: {} });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [menus, setMenus] = useState([]);

  useEffect(() => {
    api.get(`/site-section/${type}`)
      .then(res => setContent(res.data?.content || { columns: [], brand: {}, style: {} }))
      .finally(() => setLoading(false));
    api.get('/menus').then(res => setMenus(res.data.menus || []));
  }, [type]);

  // Column operations
  const addColumn = () => setContent({ ...content, columns: [...(content.columns || []), defaultColumn()] });
  const removeColumn = idx => setContent({ ...content, columns: content.columns.filter((_, i) => i !== idx) });
  const moveColumn = (from, to) => {
    const cols = [...content.columns];
    const [col] = cols.splice(from, 1);
    cols.splice(to, 0, col);
    setContent({ ...content, columns: cols });
  };

  // Item operations
  // Widget palette add
  const addItem = (colIdx, type = 'link') => {
    const cols = [...content.columns];
    cols[colIdx].items.push(defaultItem(type));
    setContent({ ...content, columns: cols });
  };

  // Preset handler
  const applySaasPreset = () => {
    setContent(saasHeaderPreset());
  };
  const removeItem = (colIdx, itemIdx) => {
    const cols = [...content.columns];
    cols[colIdx].items.splice(itemIdx, 1);
    setContent({ ...content, columns: cols });
  };
  const moveItem = (colIdx, from, to) => {
    const items = [...content.columns[colIdx].items];
    const [item] = items.splice(from, 1);
    items.splice(to, 0, item);
    const cols = [...content.columns];
    cols[colIdx].items = items;
    setContent({ ...content, columns: cols });
  };
  const updateItem = (colIdx, itemIdx, field, value) => {
    const cols = [...content.columns];
    cols[colIdx].items[itemIdx][field] = value;
    setContent({ ...content, columns: cols });
  };

  // Brand and style
  const updateBrand = (field, value) => setContent({ ...content, brand: { ...content.brand, [field]: value } });
  const updateStyle = (field, value) => setContent({ ...content, style: { ...content.style, [field]: value } });

  const save = () => {
    setSaving(true);
    api.post(`/site-section/${type}`, { content })
      .finally(() => setSaving(false));
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <h2>Edit {type.charAt(0).toUpperCase() + type.slice(1)}</h2>
      <div className="mb-4">
        <label>Logo URL: <input value={content.brand.logo || ''} onChange={e => updateBrand('logo', e.target.value)} /></label>
        <label>Name: <input value={content.brand.name || ''} onChange={e => updateBrand('name', e.target.value)} /></label>
        <label>Address: <input value={content.brand.address || ''} onChange={e => updateBrand('address', e.target.value)} /></label>
        <label>Phone: <input value={content.brand.phone || ''} onChange={e => updateBrand('phone', e.target.value)} /></label>
        <label>Email: <input value={content.brand.email || ''} onChange={e => updateBrand('email', e.target.value)} /></label>
      </div>
      <div className="mb-4">
        <label>Background Color: <input type="color" value={content.style.bg || '#222'} onChange={e => updateStyle('bg', e.target.value)} /></label>
        <label>Text Color: <input type="color" value={content.style.color || '#fff'} onChange={e => updateStyle('color', e.target.value)} /></label>
      </div>

      {/* Widget Palette */}
      <div className="mb-2 flex gap-2">
        <span>Add Widget:</span>
        {['link','icon','text','menu','button'].map(type => (
          <button key={type} style={{padding:'2px 10px',border:'1px solid #bbb',borderRadius:4,background:'#f8fafc'}} onClick={() => {
            if(content.columns.length>0) addItem(0, type);
          }}>{type.charAt(0).toUpperCase()+type.slice(1)}</button>
        ))}
        <span style={{color:'#888',fontSize:12}}>(Adds to first column)</span>
      </div>

      <div className="flex gap-4">
        {content.columns.map((col, colIdx) => (
          <div key={colIdx} style={{ minWidth: 200, border: '1px solid #ccc', padding: 8, background: '#fff' }}>
            <input
              value={col.title}
              onChange={e => {
                const cols = [...content.columns];
                cols[colIdx].title = e.target.value;
                setContent({ ...content, columns: cols });
              }}
              placeholder="Column Title"
              className="font-bold mb-2"
            />
            <button onClick={() => removeColumn(colIdx)}>Remove Column</button>
            <button disabled={colIdx === 0} onClick={() => moveColumn(colIdx, colIdx - 1)}>↑</button>
            <button disabled={colIdx === content.columns.length - 1} onClick={() => moveColumn(colIdx, colIdx + 1)}>↓</button>
            <div>
              {col.items.map((item, itemIdx) => (
                <div key={itemIdx} style={{ marginBottom: 8, border: '1px solid #eee', padding: 4 }}>
                  <select value={item.type} onChange={e => updateItem(colIdx, itemIdx, 'type', e.target.value)}>
                    <option value="link">Link</option>
                    <option value="icon">Icon</option>
                    <option value="text">Text</option>
                    <option value="menu">Menu</option>
                    <option value="button">Button</option>
                  </select>
                  {/* Link item */}
                  {item.type === 'link' && (
                    <>
                      <input placeholder="Label" value={item.label} onChange={e => updateItem(colIdx, itemIdx, 'label', e.target.value)} />
                      <input placeholder="URL" value={item.url} onChange={e => updateItem(colIdx, itemIdx, 'url', e.target.value)} />
                      <input placeholder="Icon (optional)" value={item.icon || ''} onChange={e => updateItem(colIdx, itemIdx, 'icon', e.target.value)} />
                    </>
                  )}
                  {/* Icon item */}
                  {item.type === 'icon' && (
                    <input placeholder="Icon name" value={item.icon} onChange={e => updateItem(colIdx, itemIdx, 'icon', e.target.value)} />
                  )}
                  {/* Text item */}
                  {item.type === 'text' && (
                    <input placeholder="Text" value={item.label} onChange={e => updateItem(colIdx, itemIdx, 'label', e.target.value)} />
                  )}
                  {/* Menu item */}
                  {item.type === 'menu' && (
                    <select value={item.menu_id || ''} onChange={e => updateItem(colIdx, itemIdx, 'menu_id', e.target.value)}>
                      <option value="">Select Menu</option>
                      {menus.map(menu => (
                        <option key={menu.id} value={menu.id}>{menu.title}</option>
                      ))}
                    </select>
                  )}
                  {/* Button item */}
                  {item.type === 'button' && (
                    <>
                      <input placeholder="Button Label" value={item.label} onChange={e => updateItem(colIdx, itemIdx, 'label', e.target.value)} />
                      <input placeholder="Button URL" value={item.url} onChange={e => updateItem(colIdx, itemIdx, 'url', e.target.value)} />
                      <input placeholder="Icon (optional)" value={item.icon || ''} onChange={e => updateItem(colIdx, itemIdx, 'icon', e.target.value)} />
                      <select value={item.buttonStyle || ''} onChange={e => updateItem(colIdx, itemIdx, 'buttonStyle', e.target.value)}>
                        <option value="">Style</option>
                        <option value="filled">Filled</option>
                        <option value="outline">Outline</option>
                        <option value="text">Text</option>
                      </select>
                      <input type="color" value={item.buttonColor || '#2563eb'} onChange={e => updateItem(colIdx, itemIdx, 'buttonColor', e.target.value)} title="Button Color" />
                      <select value={item.target || ''} onChange={e => updateItem(colIdx, itemIdx, 'target', e.target.value)}>
                        <option value="">Same Tab</option>
                        <option value="_blank">New Tab</option>
                      </select>
                    </>
                  )}
                  <button onClick={() => removeItem(colIdx, itemIdx)}>Remove</button>
                  <button disabled={itemIdx === 0} onClick={() => moveItem(colIdx, itemIdx, itemIdx - 1)}>↑</button>
                  <button disabled={itemIdx === col.items.length - 1} onClick={() => moveItem(colIdx, itemIdx, itemIdx + 1)}>↓</button>
                </div>
              ))}
              <div className="flex gap-1 mt-2">
                {['link','icon','text','menu','button'].map(type => (
                  <button key={type} style={{padding:'2px 8px',border:'1px solid #bbb',borderRadius:4,background:'#f3f4f6',fontSize:12}} onClick={() => addItem(colIdx, type)}>{type}</button>
                ))}
              </div>
            </div>
          </div>
        ))}
        <button onClick={addColumn}>Add Column</button>
      </div>
      <button onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
      <button type="button" className="ml-4" onClick={applySaasPreset} style={{ background: '#e0e7ef', color: '#222', border: '1px solid #b6c2d1', padding: '6px 16px', borderRadius: 6 }}>SaaS Header Preset</button>

      {/* Live Preview */}
      <div className="mt-8">
        <h3 style={{fontWeight:'bold',marginBottom:8}}>Live Preview</h3>
        <div style={{background:content.style.bg||'#222',color:content.style.color||'#fff',padding:'16px 24px',borderRadius:8,display:'flex',alignItems:'center',gap:32}}>
          {content.columns.map((col, colIdx) => (
            <div key={colIdx} style={{display:'flex',alignItems:'center',gap:16,minWidth:120}}>
              {col.items.map((item, itemIdx) => {
                if(item.type==='icon') return <span key={itemIdx} style={{fontWeight:'bold',fontSize:22}}>{item.label||'Logo'}</span>;
                if(item.type==='menu') return <span key={itemIdx} style={{fontWeight:'bold',fontSize:16}}>{item.label||'Menu'}</span>;
                if(item.type==='button') return <button key={itemIdx} style={{background:item.buttonStyle==='filled'?item.buttonColor||'#2563eb':'transparent',color:item.buttonStyle==='filled'?'#fff':item.buttonColor||'#2563eb',border:item.buttonStyle!=='text'?`1.5px solid ${item.buttonColor||'#2563eb'}`:'none',borderRadius:6,padding:'6px 18px',marginLeft:8,fontWeight:'bold',fontSize:15,cursor:'pointer'}}>{item.icon&&<span style={{marginRight:6}}>{item.icon}</span>}{item.label||'Button'}</button>;
                if(item.type==='link') return <a key={itemIdx} href={item.url||'#'} style={{color:'inherit',marginLeft:8,fontWeight:500,fontSize:15,textDecoration:'none'}}>{item.icon&&<span style={{marginRight:4}}>{item.icon}</span>}{item.label||'Link'}</a>;
                if(item.type==='text') return <span key={itemIdx} style={{marginLeft:8,fontSize:15}}>{item.label||'Text'}</span>;
                return null;
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SiteSectionBuilder;
