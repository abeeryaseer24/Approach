//! The number-heavy parts of Approach: a six-axis aircraft and the wake behind another one.
mod flight;
mod wake;
/// Grabs memory once at the start. Growing later would cut off arrays shared with the page.
#[no_mangle] pub extern "C" fn reserve(bytes: usize) { let v: Vec<u8> = Vec::with_capacity(bytes); core::hint::black_box(v.as_ptr()); }
