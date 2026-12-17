/* ---------- naming trips and places on the device ----------
   No place lookup leaves the phone: photo GPS is matched against this built-in list of places travellers go
   (India first, then popular trips abroad). [name, lat, lon, radius km, state/country, kind]
   kind: b beach, h hills/mountains, c city, t temple/heritage, n nature/wildlife. Not every village is here:
   anything unmatched keeps "Place N", which the creator can rename with one tap (that name always wins). */
const PLACES = [
  // Goa, Konkan and Karnataka coast
  ['North Goa', 15.58, 73.75, 22, 'Goa', 'b'], ['South Goa', 15.2, 73.95, 22, 'Goa', 'b'], ['Panaji', 15.49, 73.83, 8, 'Goa', 'c'], ['Gokarna', 14.55, 74.32, 15, 'Karnataka', 'b'],
  ['Alibaug', 18.64, 72.87, 15, 'Maharashtra', 'b'], ['Tarkarli', 16.03, 73.47, 15, 'Maharashtra', 'b'], ['Ratnagiri', 16.99, 73.3, 15, 'Maharashtra', 'b'], ['Udupi', 13.34, 74.75, 15, 'Karnataka', 'b'],
  ['Mangaluru', 12.91, 74.86, 15, 'Karnataka', 'c'], ['Murudeshwar', 14.09, 74.48, 10, 'Karnataka', 'b'],
  // Kerala
  ['Kochi', 9.96, 76.27, 18, 'Kerala', 'c'], ['Munnar', 10.09, 77.06, 25, 'Kerala', 'h'], ['Alleppey', 9.5, 76.34, 20, 'Kerala', 'b'], ['Kumarakom', 9.62, 76.43, 10, 'Kerala', 'n'],
  ['Varkala', 8.74, 76.72, 12, 'Kerala', 'b'], ['Kovalam', 8.4, 76.98, 8, 'Kerala', 'b'], ['Thiruvananthapuram', 8.52, 76.94, 14, 'Kerala', 'c'], ['Thekkady', 9.6, 77.16, 20, 'Kerala', 'n'],
  ['Wayanad', 11.69, 76.13, 35, 'Kerala', 'h'], ['Kozhikode', 11.26, 75.78, 15, 'Kerala', 'c'], ['Vagamon', 9.69, 76.9, 15, 'Kerala', 'h'], ['Athirappilly', 10.29, 76.57, 12, 'Kerala', 'n'],
  // Tamil Nadu and Puducherry
  ['Chennai', 13.08, 80.27, 25, 'Tamil Nadu', 'c'], ['Mahabalipuram', 12.62, 80.19, 10, 'Tamil Nadu', 't'], ['Puducherry', 11.93, 79.83, 15, 'Puducherry', 'b'], ['Ooty', 11.41, 76.7, 20, 'Tamil Nadu', 'h'],
  ['Kodaikanal', 10.24, 77.49, 18, 'Tamil Nadu', 'h'], ['Madurai', 9.93, 78.12, 15, 'Tamil Nadu', 't'], ['Rameswaram', 9.29, 79.31, 18, 'Tamil Nadu', 't'], ['Kanyakumari', 8.08, 77.54, 12, 'Tamil Nadu', 'b'],
  ['Thanjavur', 10.79, 79.14, 12, 'Tamil Nadu', 't'], ['Coimbatore', 11.02, 76.96, 18, 'Tamil Nadu', 'c'], ['Yercaud', 11.78, 78.21, 10, 'Tamil Nadu', 'h'], ['Coonoor', 11.35, 76.8, 10, 'Tamil Nadu', 'h'],
  // Karnataka inland
  ['Bengaluru', 12.97, 77.59, 30, 'Karnataka', 'c'], ['Mysuru', 12.3, 76.64, 15, 'Karnataka', 'c'], ['Coorg', 12.42, 75.74, 30, 'Karnataka', 'h'], ['Chikmagalur', 13.32, 75.77, 30, 'Karnataka', 'h'],
  ['Hampi', 15.34, 76.46, 12, 'Karnataka', 't'], ['Nandi Hills', 13.37, 77.68, 8, 'Karnataka', 'h'], ['Kabini', 11.94, 76.27, 15, 'Karnataka', 'n'], ['Bandipur', 11.67, 76.63, 15, 'Karnataka', 'n'],
  ['Sakleshpur', 12.94, 75.79, 18, 'Karnataka', 'h'], ['Dandeli', 15.25, 74.62, 15, 'Karnataka', 'n'], ['Badami', 15.92, 75.68, 12, 'Karnataka', 't'],
  // Telangana, Andhra
  ['Hyderabad', 17.39, 78.49, 30, 'Telangana', 'c'], ['Visakhapatnam', 17.69, 83.22, 20, 'Andhra Pradesh', 'b'], ['Araku Valley', 18.33, 82.87, 18, 'Andhra Pradesh', 'h'], ['Tirupati', 13.63, 79.42, 15, 'Andhra Pradesh', 't'],
  ['Vijayawada', 16.51, 80.65, 15, 'Andhra Pradesh', 'c'], ['Warangal', 17.97, 79.59, 12, 'Telangana', 't'], ['Srisailam', 16.07, 78.87, 15, 'Andhra Pradesh', 't'],
  // Maharashtra
  ['Mumbai', 19.08, 72.88, 30, 'Maharashtra', 'c'], ['Pune', 18.52, 73.86, 25, 'Maharashtra', 'c'], ['Lonavala', 18.75, 73.41, 12, 'Maharashtra', 'h'], ['Mahabaleshwar', 17.92, 73.66, 15, 'Maharashtra', 'h'],
  ['Matheran', 18.99, 73.27, 6, 'Maharashtra', 'h'], ['Nashik', 20.0, 73.79, 18, 'Maharashtra', 'c'], ['Aurangabad', 19.88, 75.34, 15, 'Maharashtra', 'c'], ['Ajanta', 20.55, 75.7, 10, 'Maharashtra', 't'],
  ['Ellora', 20.03, 75.18, 8, 'Maharashtra', 't'], ['Shirdi', 19.77, 74.48, 10, 'Maharashtra', 't'], ['Nagpur', 21.15, 79.09, 20, 'Maharashtra', 'c'], ['Tadoba', 20.25, 79.37, 25, 'Maharashtra', 'n'],
  ['Kolhapur', 16.7, 74.24, 15, 'Maharashtra', 'c'], ['Igatpuri', 19.7, 73.56, 10, 'Maharashtra', 'h'], ['Panchgani', 17.92, 73.8, 6, 'Maharashtra', 'h'],
  // Gujarat
  ['Ahmedabad', 23.02, 72.57, 25, 'Gujarat', 'c'], ['Rann of Kutch', 23.84, 69.7, 60, 'Gujarat', 'n'], ['Bhuj', 23.24, 69.67, 15, 'Gujarat', 'c'], ['Dwarka', 22.24, 68.97, 15, 'Gujarat', 't'],
  ['Somnath', 20.89, 70.4, 12, 'Gujarat', 't'], ['Gir', 21.13, 70.82, 30, 'Gujarat', 'n'], ['Statue of Unity', 21.84, 73.72, 10, 'Gujarat', 't'], ['Saputara', 20.58, 73.75, 10, 'Gujarat', 'h'],
  ['Vadodara', 22.31, 73.18, 15, 'Gujarat', 'c'], ['Surat', 21.17, 72.83, 18, 'Gujarat', 'c'], ['Diu', 20.71, 70.98, 12, 'Daman and Diu', 'b'], ['Daman', 20.4, 72.83, 10, 'Daman and Diu', 'b'],
  // Rajasthan
  ['Jaipur', 26.91, 75.79, 25, 'Rajasthan', 'c'], ['Udaipur', 24.59, 73.71, 18, 'Rajasthan', 'c'], ['Jodhpur', 26.24, 73.02, 18, 'Rajasthan', 'c'], ['Jaisalmer', 26.92, 70.91, 30, 'Rajasthan', 'n'],
  ['Pushkar', 26.49, 74.55, 8, 'Rajasthan', 't'], ['Ajmer', 26.45, 74.64, 10, 'Rajasthan', 't'], ['Mount Abu', 24.59, 72.71, 12, 'Rajasthan', 'h'], ['Ranthambore', 26.02, 76.5, 25, 'Rajasthan', 'n'],
  ['Bikaner', 28.02, 73.31, 15, 'Rajasthan', 'c'], ['Chittorgarh', 24.88, 74.62, 12, 'Rajasthan', 't'], ['Kumbhalgarh', 25.15, 73.59, 12, 'Rajasthan', 't'], ['Bundi', 25.44, 75.64, 10, 'Rajasthan', 't'],
  // Delhi, UP, MP
  ['Delhi', 28.63, 77.22, 35, 'Delhi', 'c'], ['Gurugram', 28.46, 77.03, 15, 'Haryana', 'c'], ['Noida', 28.54, 77.39, 15, 'Uttar Pradesh', 'c'], ['Agra', 27.18, 78.02, 18, 'Uttar Pradesh', 't'],
  ['Mathura', 27.49, 77.67, 10, 'Uttar Pradesh', 't'], ['Vrindavan', 27.58, 77.7, 6, 'Uttar Pradesh', 't'], ['Varanasi', 25.32, 83.01, 18, 'Uttar Pradesh', 't'], ['Lucknow', 26.85, 80.95, 20, 'Uttar Pradesh', 'c'],
  ['Ayodhya', 26.8, 82.2, 12, 'Uttar Pradesh', 't'], ['Prayagraj', 25.44, 81.85, 15, 'Uttar Pradesh', 't'], ['Khajuraho', 24.85, 79.93, 12, 'Madhya Pradesh', 't'], ['Bhopal', 23.26, 77.41, 18, 'Madhya Pradesh', 'c'],
  ['Indore', 22.72, 75.86, 18, 'Madhya Pradesh', 'c'], ['Ujjain', 23.18, 75.78, 12, 'Madhya Pradesh', 't'], ['Pachmarhi', 22.47, 78.43, 15, 'Madhya Pradesh', 'h'], ['Kanha', 22.33, 80.61, 30, 'Madhya Pradesh', 'n'],
  ['Bandhavgarh', 23.7, 81.03, 25, 'Madhya Pradesh', 'n'], ['Orchha', 25.35, 78.64, 8, 'Madhya Pradesh', 't'], ['Gwalior', 26.22, 78.18, 15, 'Madhya Pradesh', 'c'], ['Mandu', 22.34, 75.4, 8, 'Madhya Pradesh', 't'],
  ['Jim Corbett', 29.53, 78.77, 30, 'Uttarakhand', 'n'],
  // Uttarakhand
  ['Rishikesh', 30.09, 78.27, 15, 'Uttarakhand', 'n'], ['Haridwar', 29.95, 78.16, 12, 'Uttarakhand', 't'], ['Mussoorie', 30.46, 78.07, 12, 'Uttarakhand', 'h'], ['Dehradun', 30.32, 78.03, 15, 'Uttarakhand', 'c'],
  ['Nainital', 29.39, 79.45, 15, 'Uttarakhand', 'h'], ['Auli', 30.53, 79.57, 12, 'Uttarakhand', 'h'], ['Kedarnath', 30.73, 79.07, 15, 'Uttarakhand', 't'], ['Badrinath', 30.74, 79.49, 12, 'Uttarakhand', 't'],
  ['Valley of Flowers', 30.73, 79.6, 10, 'Uttarakhand', 'n'], ['Almora', 29.6, 79.66, 15, 'Uttarakhand', 'h'], ['Ranikhet', 29.64, 79.43, 10, 'Uttarakhand', 'h'], ['Chopta', 30.49, 79.21, 12, 'Uttarakhand', 'h'],
  ['Lansdowne', 29.84, 78.68, 8, 'Uttarakhand', 'h'], ['Kausani', 29.84, 79.6, 8, 'Uttarakhand', 'h'], ['Mukteshwar', 29.47, 79.65, 8, 'Uttarakhand', 'h'],
  // Himachal Pradesh
  ['Shimla', 31.1, 77.17, 15, 'Himachal Pradesh', 'h'], ['Manali', 32.24, 77.19, 15, 'Himachal Pradesh', 'h'], ['Kasol', 32.01, 77.31, 10, 'Himachal Pradesh', 'h'], ['Dharamshala', 32.22, 76.32, 12, 'Himachal Pradesh', 'h'],
  ['McLeod Ganj', 32.24, 76.32, 5, 'Himachal Pradesh', 'h'], ['Dalhousie', 32.54, 75.97, 12, 'Himachal Pradesh', 'h'], ['Kasauli', 30.9, 76.96, 8, 'Himachal Pradesh', 'h'], ['Spiti', 32.25, 78.03, 45, 'Himachal Pradesh', 'h'],
  ['Kullu', 31.96, 77.11, 10, 'Himachal Pradesh', 'h'], ['Bir Billing', 32.05, 76.72, 8, 'Himachal Pradesh', 'h'], ['Sissu', 32.48, 77.13, 10, 'Himachal Pradesh', 'h'], ['Kalpa', 31.54, 78.26, 15, 'Himachal Pradesh', 'h'],
  ['Chitkul', 31.35, 78.44, 8, 'Himachal Pradesh', 'h'], ['Khajjiar', 32.55, 76.06, 6, 'Himachal Pradesh', 'h'], ['Tirthan Valley', 31.64, 77.45, 12, 'Himachal Pradesh', 'n'], ['Solang', 32.32, 77.16, 5, 'Himachal Pradesh', 'h'],
  ['Chail', 30.97, 77.2, 6, 'Himachal Pradesh', 'h'], ['Jibhi', 31.59, 77.36, 6, 'Himachal Pradesh', 'h'],
  // Punjab, Chandigarh, J&K, Ladakh
  ['Amritsar', 31.63, 74.87, 15, 'Punjab', 't'], ['Chandigarh', 30.73, 76.78, 15, 'Chandigarh', 'c'], ['Srinagar', 34.08, 74.8, 18, 'Jammu and Kashmir', 'h'], ['Gulmarg', 34.05, 74.38, 10, 'Jammu and Kashmir', 'h'],
  ['Pahalgam', 34.01, 75.32, 12, 'Jammu and Kashmir', 'h'], ['Sonamarg', 34.3, 75.29, 10, 'Jammu and Kashmir', 'h'], ['Jammu', 32.73, 74.86, 15, 'Jammu and Kashmir', 'c'], ['Vaishno Devi', 33.03, 74.95, 10, 'Jammu and Kashmir', 't'],
  ['Leh', 34.15, 77.58, 25, 'Ladakh', 'h'], ['Nubra Valley', 34.6, 77.6, 30, 'Ladakh', 'h'], ['Pangong Lake', 33.75, 78.65, 30, 'Ladakh', 'n'], ['Kargil', 34.56, 76.13, 15, 'Ladakh', 'h'],
  // East and Northeast
  ['Kolkata', 22.57, 88.36, 25, 'West Bengal', 'c'], ['Darjeeling', 27.04, 88.26, 15, 'West Bengal', 'h'], ['Kalimpong', 27.06, 88.47, 10, 'West Bengal', 'h'], ['Sundarbans', 21.95, 88.9, 40, 'West Bengal', 'n'],
  ['Digha', 21.63, 87.51, 12, 'West Bengal', 'b'], ['Gangtok', 27.33, 88.61, 15, 'Sikkim', 'h'], ['Pelling', 27.3, 88.24, 12, 'Sikkim', 'h'], ['Lachung', 27.69, 88.74, 15, 'Sikkim', 'h'],
  ['Tsomgo Lake', 27.37, 88.76, 8, 'Sikkim', 'n'], ['Shillong', 25.58, 91.89, 15, 'Meghalaya', 'h'], ['Cherrapunji', 25.27, 91.73, 12, 'Meghalaya', 'n'], ['Dawki', 25.19, 92.02, 8, 'Meghalaya', 'n'],
  ['Guwahati', 26.14, 91.74, 18, 'Assam', 'c'], ['Kaziranga', 26.58, 93.17, 30, 'Assam', 'n'], ['Tawang', 27.59, 91.86, 15, 'Arunachal Pradesh', 'h'], ['Ziro', 27.55, 93.83, 12, 'Arunachal Pradesh', 'h'],
  ['Puri', 19.81, 85.83, 12, 'Odisha', 'b'], ['Konark', 19.89, 86.09, 8, 'Odisha', 't'], ['Bhubaneswar', 20.3, 85.82, 15, 'Odisha', 'c'], ['Chilika', 19.72, 85.32, 30, 'Odisha', 'n'],
  ['Patna', 25.59, 85.14, 15, 'Bihar', 'c'], ['Bodh Gaya', 24.7, 84.99, 10, 'Bihar', 't'], ['Ranchi', 23.34, 85.31, 15, 'Jharkhand', 'c'], ['Kohima', 25.67, 94.11, 12, 'Nagaland', 'h'],
  ['Imphal', 24.82, 93.94, 15, 'Manipur', 'c'], ['Aizawl', 23.73, 92.72, 12, 'Mizoram', 'h'], ['Agartala', 23.83, 91.29, 12, 'Tripura', 'c'], ['Raipur', 21.25, 81.63, 15, 'Chhattisgarh', 'c'],
  // islands
  ['Port Blair', 11.62, 92.73, 15, 'Andaman and Nicobar', 'b'], ['Havelock Island', 11.98, 92.99, 12, 'Andaman and Nicobar', 'b'], ['Neil Island', 11.83, 93.04, 8, 'Andaman and Nicobar', 'b'], ['Lakshadweep', 10.57, 72.64, 60, 'Lakshadweep', 'b'],
  // abroad: places Indian families and friends often go
  ['Dubai', 25.2, 55.27, 35, 'UAE', 'c'], ['Abu Dhabi', 24.45, 54.38, 30, 'UAE', 'c'], ['Singapore', 1.35, 103.82, 25, 'Singapore', 'c'], ['Bangkok', 13.76, 100.5, 30, 'Thailand', 'c'],
  ['Phuket', 7.88, 98.39, 30, 'Thailand', 'b'], ['Pattaya', 12.93, 100.88, 15, 'Thailand', 'b'], ['Krabi', 8.09, 98.91, 30, 'Thailand', 'b'], ['Chiang Mai', 18.79, 98.98, 20, 'Thailand', 'c'],
  ['Bali', -8.45, 115.19, 70, 'Indonesia', 'b'], ['Kuala Lumpur', 3.14, 101.69, 25, 'Malaysia', 'c'], ['Langkawi', 6.35, 99.8, 25, 'Malaysia', 'b'], ['Maldives', 4.17, 73.51, 120, 'Maldives', 'b'],
  ['Colombo', 6.93, 79.86, 18, 'Sri Lanka', 'c'], ['Kandy', 7.29, 80.63, 15, 'Sri Lanka', 'h'], ['Ella', 6.87, 81.05, 12, 'Sri Lanka', 'h'], ['Galle', 6.03, 80.22, 12, 'Sri Lanka', 'b'],
  ['Kathmandu', 27.71, 85.32, 20, 'Nepal', 'c'], ['Pokhara', 28.21, 83.99, 15, 'Nepal', 'h'], ['Thimphu', 27.47, 89.64, 15, 'Bhutan', 'h'], ['Paro', 27.43, 89.42, 12, 'Bhutan', 'h'],
  ['Hanoi', 21.03, 105.85, 20, 'Vietnam', 'c'], ['Ha Long Bay', 20.91, 107.18, 30, 'Vietnam', 'n'], ['Ho Chi Minh City', 10.78, 106.7, 25, 'Vietnam', 'c'], ['Da Nang', 16.05, 108.21, 20, 'Vietnam', 'b'],
  ['Hong Kong', 22.32, 114.17, 25, 'Hong Kong', 'c'], ['Tokyo', 35.68, 139.69, 40, 'Japan', 'c'], ['Kyoto', 35.01, 135.77, 15, 'Japan', 't'], ['Seoul', 37.57, 126.98, 30, 'South Korea', 'c'],
  ['Mauritius', -20.25, 57.55, 50, 'Mauritius', 'b'], ['Seychelles', -4.68, 55.49, 50, 'Seychelles', 'b'], ['Doha', 25.29, 51.53, 25, 'Qatar', 'c'], ['Muscat', 23.59, 58.41, 25, 'Oman', 'c'],
  ['Istanbul', 41.01, 28.98, 35, 'Turkey', 'c'], ['Cappadocia', 38.64, 34.83, 25, 'Turkey', 'n'], ['London', 51.51, -0.13, 35, 'UK', 'c'], ['Edinburgh', 55.95, -3.19, 15, 'UK', 'c'],
  ['Paris', 48.86, 2.35, 30, 'France', 'c'], ['Nice', 43.7, 7.27, 15, 'France', 'b'], ['Swiss Alps', 46.6, 7.95, 45, 'Switzerland', 'h'], ['Zurich', 47.38, 8.54, 15, 'Switzerland', 'c'],
  ['Geneva', 46.2, 6.14, 12, 'Switzerland', 'c'], ['Lucerne', 47.05, 8.31, 12, 'Switzerland', 'h'], ['Amsterdam', 52.37, 4.9, 20, 'Netherlands', 'c'], ['Rome', 41.9, 12.5, 25, 'Italy', 'c'],
  ['Venice', 45.44, 12.33, 12, 'Italy', 'c'], ['Florence', 43.77, 11.26, 12, 'Italy', 'c'], ['Barcelona', 41.39, 2.17, 20, 'Spain', 'c'], ['Prague', 50.08, 14.44, 18, 'Czechia', 'c'],
  ['Vienna', 48.21, 16.37, 18, 'Austria', 'c'], ['Santorini', 36.39, 25.46, 15, 'Greece', 'b'], ['Athens', 37.98, 23.73, 20, 'Greece', 'c'], ['New York', 40.71, -74.01, 35, 'USA', 'c'],
  ['San Francisco', 37.77, -122.42, 25, 'USA', 'c'], ['Las Vegas', 36.17, -115.14, 20, 'USA', 'c'], ['Los Angeles', 34.05, -118.24, 40, 'USA', 'c'], ['Orlando', 28.54, -81.38, 25, 'USA', 'c'],
  ['Toronto', 43.65, -79.38, 30, 'Canada', 'c'], ['Niagara Falls', 43.08, -79.07, 12, 'Canada', 'n'], ['Vancouver', 49.28, -123.12, 25, 'Canada', 'c'], ['Banff', 51.18, -115.57, 30, 'Canada', 'h'],
  ['Sydney', -33.87, 151.21, 35, 'Australia', 'c'], ['Melbourne', -37.81, 144.96, 35, 'Australia', 'c'], ['Queenstown', -45.03, 168.66, 25, 'New Zealand', 'h'], ['Cape Town', -33.92, 18.42, 30, 'South Africa', 'c'],
  ['Nairobi', -1.29, 36.82, 25, 'Kenya', 'c'], ['Maasai Mara', -1.49, 35.14, 50, 'Kenya', 'n'], ['Baku', 40.41, 49.87, 20, 'Azerbaijan', 'c'], ['Almaty', 43.24, 76.89, 25, 'Kazakhstan', 'c'],
  ['Tbilisi', 41.72, 44.79, 18, 'Georgia', 'c'],
];
const STATE_SHORT = { 'Himachal Pradesh': 'Himachal', 'Jammu and Kashmir': 'Kashmir', 'Andaman and Nicobar': 'Andamans', 'Arunachal Pradesh': 'Arunachal', 'Madhya Pradesh': 'Madhya Pradesh', 'Uttar Pradesh': 'UP' };
/* the named place a GPS point is in (nearest whose radius covers it), or null */
function placeAt(lat, lon) {
  let best = null, bd = 1e9;
  for (const p of PLACES) { if (Math.abs(p[1] - lat) > 1.2 || Math.abs(p[2] - lon) > 1.6) continue; const d = haversine(lat, lon, p[1], p[2]); if (d <= p[3] && d / p[3] < bd) { bd = d / p[3]; best = p; } }
  return best && { name: best[0], region: best[4], kind: best[5] };
}
const joinNames = l => l.length <= 1 ? l[0] || '' : l.length === 2 ? `${l[0]} & ${l[1]}` : `${l.slice(0, -1).join(', ')} & ${l[l.length - 1]}`;
/* "Goa weekend · Nov 2026", "Manali & Kasol · Oct 2026", "Delhi to Jaipur road trip · Mar 2026", "Mountain trip · Oct 2026" */
function autoTitle(P) {
  const items = ready(P); if (!items.length) return P.title;
  const t0 = Math.min(...items.map(i => i.time)), t1 = Math.max(...items.map(i => i.time));
  const m0 = fmtMonthShort(t0), m1 = fmtMonthShort(t1), when = m0 === m1 ? m0 : new Date(t0).getUTCFullYear() === new Date(t1).getUTCFullYear() ? `${m0.split(' ')[0]} – ${m1}` : `${m0} – ${m1}`;
  const days = P._days?.length || 1, wd = new Set((P._days || []).map(d => new Date(d.key.slice(0, 10) + 'T12:00:00Z').getUTCDay())), weekend = days <= 3 && (wd.has(6) || wd.has(0));
  // named places in the order visited, the ones with few photos left out
  const seen = [];
  for (const d of [...(P._dests || [])].sort((a, b) => (a.t0 || 0) - (b.t0 || 0))) {
    const nm = P.names.dest[d.id] || d.place?.name; if (!nm || seen.some(s => s.name === nm)) continue;
    if (d.n < Math.max(2, items.filter(i => i.lat != null).length * 0.08) && (P._dests.length > 1)) continue;
    seen.push({ name: nm, region: d.place?.region, km: 0, d });
  }
  let what;
  if (seen.length >= 3) {
    const regions = new Set(seen.map(s => s.region).filter(Boolean)), far = haversine(seen[0].d.lat, seen[0].d.lon, seen[seen.length - 1].d.lat, seen[seen.length - 1].d.lon);
    what = regions.size === 1 && seen[0].region ? `${STATE_SHORT[seen[0].region] || seen[0].region} ${far > 60 ? 'road trip' : 'trip'}` : far > 60 ? `${seen[0].name} to ${seen[seen.length - 1].name} road trip` : `${seen[0].name} & around`;
  } else if (seen.length) what = `${joinNames(seen.map(s => s.name))}${weekend ? ' weekend' : seen.length === 1 ? ' trip' : ''}`;
  else {
    // no named place: say what the photos show
    const pr = tripProfile(P), k = [['beach', pr.beach], ['mountain', pr.mountain], ['city', pr.city], ['nature', pr.nature]].sort((a, b) => b[1] - a[1])[0];
    what = k[1] >= 0.3 ? { beach: weekend ? 'Beach weekend' : 'Beach holiday', mountain: weekend ? 'Weekend in the hills' : 'Mountain trip', city: weekend ? 'City weekend' : 'City break', nature: 'Into the green' }[k[0]] : weekend ? 'Weekend getaway' : days === 1 ? 'Day out' : 'Our trip';
  }
  return `${what} · ${when}`;
}
const MONTHS3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtMonthShort(ms) { const d = new Date(ms); return MONTHS3[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
