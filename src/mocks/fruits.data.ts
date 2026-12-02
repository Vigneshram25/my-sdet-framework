export interface Fruit {
    name: string;
    id: number;
}

// Unique names, so they can never collide with the real API's fruits
export const mockFruits: Fruit[] = [
    { name: 'Mock Mango', id: 901 },
    { name: 'Mock Jackfruit', id: 902 },
    { name: 'Mock Guava', id: 903},
];
