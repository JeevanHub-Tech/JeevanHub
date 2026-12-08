import { getDefaultCartItems, getDoctorCart, getCheckoutCartItems, getCheckoutCartUrl } from './cartData';

describe('cart response helpers', () => {
	 test('reads checkout items from the API defaultCart response', () => {
		expect(getDefaultCartItems({
			defaultCart: {
				items: [{ _id: 'item-1', quantity: 2 }]
			}
		})).toEqual([{ _id: 'item-1', quantity: 2 }]);
	});

	 test('returns an empty list for an empty or malformed cart response', () => {
		expect(getDefaultCartItems({ defaultCart: null })).toEqual([]);
		expect(getDefaultCartItems(null)).toEqual([]);
	});

	 test('requests only the default cart for checkout when no doctorId is provided', () => {
		expect(getCheckoutCartUrl('patient-1')).toBe('/api/cart/patient-1?scope=default');
	});

	 test('requests the matching doctor cart when doctorId is provided', () => {
		expect(getCheckoutCartUrl('patient-1', 'doc-42')).toBe('/api/cart/patient-1?doctorId=doc-42');
	});

	 test('selects the matching doctor cart items when doctorId is provided', () => {
		const payload = {
			defaultCart: { items: [{ _id: 'default-1' }] },
			doctorCarts: [
				{ doctorId: { _id: 'doc-1', firstName: 'A', lastName: 'B' }, items: [{ _id: 'rx-1' }] },
				{ doctorId: { _id: 'doc-2', firstName: 'C', lastName: 'D' }, items: [{ _id: 'rx-2' }] },
			],
		};
		expect(getDoctorCart(payload, 'doc-2')?.doctorId?.firstName).toBe('C');
		expect(getCheckoutCartItems(payload, 'doc-2')).toEqual([{ _id: 'rx-2' }]);
		expect(getCheckoutCartItems(payload, 'missing')).toEqual([]);
		expect(getCheckoutCartItems(payload)).toEqual([{ _id: 'default-1' }]);
	});
});
