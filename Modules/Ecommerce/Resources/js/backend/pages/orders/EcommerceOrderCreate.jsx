import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import PageTitle from '@backend/components/PageTitle';
import { Button } from '@backend/components/ui/button';
import useCan from '@backend/hooks/useCan';
import CustomerFormDrawer from '@backend/pages/customers/CustomerFormDrawer';
import { toastNotify } from '@backend/utils/toast';

import { ecommerceOrderService } from '../../services/ecommerceOrderService';
import CustomerSection from './create-order/CustomerSection';
import { DeliverySection } from './create-order/DeliveryPaymentSection';
import OrderInformationSection from './create-order/OrderInformationSection';
import OrderSummary from './create-order/OrderSummary';
import ProductsSection from './create-order/ProductsSection';

const emptyAddress = {
    country_id: '', country: '', state: '', city: '', postal_code: '', address: '', area: '', district: '',
};

const initialForm = {
    customer_mode: 'existing',
    customer_id: '',
    walk_in_customer: { name: '', phone: '', email: '' },
    items: [],
    discount_type: 'fixed',
    discount_value: '0',
    shipping_total: '0',
    // null: the charge from Cash on delivery settings
    payment_fee: null,
    tax_total: '0',
    shipping_address: emptyAddress,
    courier: '',
    payment_mode: 'pay_later',
    payment_method: '',
    received_amount: '0',
    payment_reference: '',
    payment_note: '',
    payment_details: {},
    order_source: 'phone',
    assigned_to: '',
    customer_note: '',
    internal_note: '',
    create_confirmed: false,
};

const customerAddress = (customer) => customer?.shipping_address || {
    country_id: customer?.present_country_id || '',
    country: customer?.present_country || customer?.country || '',
    state: customer?.present_state || customer?.state || '',
    city: customer?.present_city || customer?.city || '',
    postal_code: customer?.present_postal_code || customer?.zip_code || '',
    address: customer?.present_address || customer?.address || '',
    area: customer?.present_area || '',
    district: customer?.present_district || '',
};

const withDefaultCountry = (address, country) => {
    const nextAddress = { ...emptyAddress, ...address };
    if (!nextAddress.country_id && country?.id) {
        nextAddress.country_id = country.id;
        nextAddress.country = country.name;
    }
    return nextAddress;
};

const validationErrors = (error) => Object.fromEntries(
    Object.entries(error.response?.data?.errors || {}).map(([key, messages]) => [
        key,
        Array.isArray(messages) ? messages[0] : messages,
    ]),
);

const errorMessage = (error, fallback) => {
    const errors = validationErrors(error);
    return Object.values(errors)[0] || error.response?.data?.message || fallback;
};

export default function EcommerceOrderCreate() {
    const navigate = useNavigate();
    const can = useCan();
    const canDiscount = can('ecommerce-orders-discount');
    const canConfirm = can('ecommerce-orders-edit');
    const canAssign = can('ecommerce-orders-assign');
    const [form, setForm] = useState(initialForm);
    const [customer, setCustomer] = useState(null);
    const [options, setOptions] = useState({ currency: null, default_country: null, sources: [] });
    const [quote, setQuote] = useState(null);
    const [quoteLoading, setQuoteLoading] = useState(false);
    const [quoteError, setQuoteError] = useState('');
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
    const [paymentAmountManual, setPaymentAmountManual] = useState(false);
    const quoteRequest = useRef(0);

    useEffect(() => {
        ecommerceOrderService.createOptions()
            .then((response) => {
                const nextOptions = response.data?.data || { currency: null, default_country: null, sources: [] };
                setOptions(nextOptions);
                setForm((current) => ({
                    ...current,
                    shipping_address: withDefaultCountry(current.shipping_address, nextOptions.default_country),
                }));
            })
            .catch((error) => toastNotify.error(errorMessage(error, 'Could not load order options.')));
    }, []);

    const quotePayload = useMemo(() => ({
        customer_mode: form.customer_mode,
        customer_id: form.customer_id,
        items: form.items.map(({ product_id, variant_id, quantity }) => ({ product_id, variant_id, quantity })),
        discount_type: canDiscount ? form.discount_type : 'fixed',
        discount_value: canDiscount ? Number(form.discount_value || 0) : 0,
        shipping_address: { city: form.shipping_address.city, state: form.shipping_address.state, country: form.shipping_address.country },
        shipping_total: Number(form.shipping_total || 0),
        tax_total: Number(form.tax_total || 0),
        payment_mode: form.payment_mode,
        payment_fee: form.payment_fee === '' ? null : form.payment_fee,
        received_amount: Number(form.received_amount || 0),
    }), [canDiscount, form.customer_id, form.customer_mode, form.discount_type, form.discount_value, form.items, form.payment_fee, form.payment_mode, form.received_amount, form.shipping_address.city, form.shipping_address.country, form.shipping_address.state, form.shipping_total, form.tax_total]);

    useEffect(() => {
        if ((quotePayload.customer_mode === 'existing' && !quotePayload.customer_id) || !quotePayload.items.length) {
            setQuote(null);
            setQuoteError('');
            return undefined;
        }

        const currentRequest = ++quoteRequest.current;
        const timer = setTimeout(async () => {
            setQuoteLoading(true);
            try {
                const response = await ecommerceOrderService.quote(quotePayload);
                if (currentRequest === quoteRequest.current) {
                    setQuote(response.data?.data || null);
                    setQuoteError('');
                }
            } catch (error) {
                if (currentRequest === quoteRequest.current) {
                    setQuote(null);
                    setQuoteError(errorMessage(error, 'Could not calculate this order.'));
                }
            } finally {
                if (currentRequest === quoteRequest.current) setQuoteLoading(false);
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [quotePayload]);

    useEffect(() => {
        if (form.payment_mode !== 'record_payment' || paymentAmountManual || !quote?.grand_total) return;

        setForm((current) => ({
            ...current,
            received_amount: String(quote.grand_total),
        }));
    }, [form.payment_mode, paymentAmountManual, quote?.grand_total]);

    const change = useCallback((key, value) => {
        setForm((current) => ({ ...current, [key]: value }));
        setErrors((current) => ({ ...current, [key]: undefined }));
    }, []);

    const changePayment = useCallback((key, value, keepAutomatic = false) => {
        if (key === 'received_amount') setPaymentAmountManual(!keepAutomatic);
        change(key, value);
    }, [change]);

    const changePaymentMode = useCallback((mode) => {
        setPaymentAmountManual(false);
        setForm((current) => ({
            ...current,
            payment_mode: mode,
            payment_fee: null,
            payment_method: '',
            received_amount: mode === 'record_payment' ? String(quote?.grand_total || 0) : '0',
            payment_reference: '',
            payment_note: '',
            payment_details: {},
        }));
        setErrors((current) => ({
            ...current,
            payment_mode: undefined,
            payment_method: undefined,
            received_amount: undefined,
        }));
    }, [quote?.grand_total]);

    const selectCustomer = useCallback((id, selected) => {
        setCustomer(selected);
        setForm((current) => ({
            ...current,
            customer_id: id ? Number(id) : '',
            shipping_address: withDefaultCountry(
                selected ? customerAddress(selected) : emptyAddress,
                options.default_country,
            ),
        }));
        setErrors((current) => ({ ...current, customer_id: undefined }));
    }, [options.default_country]);

    const selectCustomerMode = useCallback((mode) => {
        setCustomer(null);
        setForm((current) => ({
            ...current,
            customer_mode: mode,
            customer_id: '',
            items: [],
            shipping_address: withDefaultCountry(emptyAddress, options.default_country),
        }));
        setErrors({});
    }, [options.default_country]);

    const changeWalkInCustomer = useCallback((key, value) => {
        setForm((current) => ({
            ...current,
            walk_in_customer: { ...current.walk_in_customer, [key]: value },
        }));
        setErrors((current) => ({ ...current, ['walk_in_customer.' + key]: undefined }));
    }, []);

    const addProduct = useCallback((product) => {
        setForm((current) => {
            const existing = current.items.find((item) => item.line_key === product.line_key);
            if (existing) {
                return {
                    ...current,
                    items: current.items.map((item) => item.line_key === product.line_key
                        ? { ...item, quantity: Math.min(item.quantity + 1, item.maximum_quantity || Number.MAX_SAFE_INTEGER) }
                        : item),
                };
            }
            return {
                ...current,
                items: [...current.items, { ...product, quantity: Math.max(1, Number(product.minimum_quantity || 1)) }],
            };
        });
        setErrors((current) => ({ ...current, items: undefined }));
    }, []);

    const setQuantity = useCallback((lineKey, requested) => {
        setForm((current) => ({
            ...current,
            items: current.items.map((item) => {
                if (item.line_key !== lineKey) return item;
                const minimum = Math.max(1, Number(item.minimum_quantity || 1));
                const stockMaximum = item.manage_stock && !item.allow_backorders ? Number(item.stock) : Number.MAX_SAFE_INTEGER;
                const maximum = Math.min(Number(item.maximum_quantity || Number.MAX_SAFE_INTEGER), stockMaximum);
                return { ...item, quantity: Math.max(minimum, Math.min(Number(requested || minimum), maximum)) };
            }),
        }));
    }, []);

    const removeProduct = useCallback((lineKey) => {
        setForm((current) => ({ ...current, items: current.items.filter((item) => item.line_key !== lineKey) }));
    }, []);

    const changeAddress = useCallback((key, value) => {
        setForm((current) => ({
            ...current,
            shipping_address: { ...current.shipping_address, [key]: value },
        }));
        setErrors((current) => ({ ...current, ['shipping_address.' + key]: undefined }));
    }, []);

    const customerCreated = useCallback((createdCustomer) => {
        if (!createdCustomer?.id) return;
        selectCustomer(createdCustomer.id, createdCustomer);
    }, [selectCustomer]);

    const submit = async () => {
        setErrors({});
        if (form.customer_mode === 'existing' && !form.customer_id) {
            setErrors({ customer_id: 'Select a customer.' });
            return;
        }
        if (form.customer_mode === 'walk_in' && (!form.walk_in_customer.name.trim() || !form.walk_in_customer.phone.trim())) {
            setErrors({
                ...(!form.walk_in_customer.name.trim() ? { 'walk_in_customer.name': 'Enter the customer name.' } : {}),
                ...(!form.walk_in_customer.phone.trim() ? { 'walk_in_customer.phone': 'Enter a phone number.' } : {}),
            });
            return;
        }
        if (!form.items.length) {
            setErrors({ items: 'Add at least one product.' });
            return;
        }

        setSubmitting(true);
        try {
            const response = await ecommerceOrderService.create({ ...form, ...quotePayload });
            const order = response.data?.data;
            toastNotify.success(response.data?.message || 'Order created successfully.');
            navigate(order?.id ? '/admin/ecommerce/orders/' + order.id : '/admin/ecommerce/orders');
        } catch (error) {
            const nextErrors = validationErrors(error);
            setErrors(nextErrors);
            toastNotify.error(errorMessage(error, 'Could not create the order.'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className={'space-y-5 p-4 md:p-6'}>
            <PageTitle title={'Create Order'} />
            <header className={'flex items-start gap-3'}>
                <Button type={'button'} variant={'outline'} size={'icon'} onClick={() => navigate('/admin/ecommerce/orders')}><ArrowLeft size={18} /></Button>
                <div>
                    <h1 className={'text-2xl font-bold text-slate-950'}>Create Order</h1>
                    <p className={'mt-1 text-sm text-slate-500'}>Create phone, Facebook, WhatsApp or other manually received orders.</p>
                </div>
            </header>

            <div className={'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]'}>
                <main className={'space-y-5'}>
                    <CustomerSection
                        mode={form.customer_mode}
                        customer={customer}
                        customerId={form.customer_id}
                        walkInCustomer={form.walk_in_customer}
                        errors={errors}
                        onMode={selectCustomerMode}
                        onCustomer={selectCustomer}
                        onWalkIn={changeWalkInCustomer}
                        onAddCustomer={() => setCustomerDrawerOpen(true)}
                    />
                    <ProductsSection customerId={form.customer_id} enabled={form.customer_mode === 'walk_in' || Boolean(form.customer_id)} currency={options.currency} items={form.items} quoteItems={quote?.items} error={errors.items} onAdd={addProduct} onQuantity={setQuantity} onRemove={removeProduct} />
                    <DeliverySection address={form.shipping_address} courier={form.courier} shippingTotal={form.shipping_total} suggestedShipping={quote?.suggested_shipping} requiresShipping={quote?.requires_shipping ?? true} errors={errors} onAddress={changeAddress} onChange={change} />
                    <OrderInformationSection sources={options.sources} source={form.order_source} assignedTo={form.assigned_to} canAssign={canAssign && options.has_multiple_staff === true} customerNote={form.customer_note} internalNote={form.internal_note} errors={errors} onChange={change} />
                </main>

                <OrderSummary
                    currency={options.currency}
                    quote={quote}
                    canDiscount={canDiscount}
                    canConfirm={canConfirm}
                    createConfirmed={form.create_confirmed}
                    discountType={form.discount_type}
                    discountValue={form.discount_value}
                    taxTotal={form.tax_total}
                    paymentMode={form.payment_mode}
                    paymentFee={form.payment_fee}
                    paymentMethod={form.payment_method}
                    receivedAmount={form.received_amount}
                    paymentReference={form.payment_reference}
                    paymentDetails={form.payment_details}
                    paymentNote={form.payment_note}
                    codAvailable={options.cod_available !== false}
                    errors={errors}
                    loading={quoteLoading}
                    submitting={submitting}
                    disabled={!quote || (form.payment_mode === 'cash_on_delivery' && options.cod_available === false) || (form.payment_mode === 'record_payment' && (!form.payment_method || Number(form.received_amount || 0) <= 0))}
                    error={quoteError}
                    onChange={changePayment}
                    onPaymentModeChange={changePaymentMode}
                    onSubmit={submit}
                />
            </div>

            <CustomerFormDrawer open={customerDrawerOpen} onClose={() => setCustomerDrawerOpen(false)} onSuccess={customerCreated} />
        </div>
    );
}
