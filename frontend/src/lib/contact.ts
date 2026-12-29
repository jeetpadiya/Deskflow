export const validPhone = (value:string) => /^(?=(?:\D*\d){6})[+\d() .-]{6,32}$/.test(value.trim());
export const validEmail = (value:string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
