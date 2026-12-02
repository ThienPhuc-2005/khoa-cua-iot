# LibreOffice không giao diện để xuất slide thành ảnh, kiểm tràn chữ / chồng hình trước khi nộp.
# Liberation Sans cùng bề rộng chữ với Arial (font của slide) và có đủ dấu tiếng Việt, nên ảnh xem thử
# ngắt dòng giống PowerPoint. Dựng một lần (~650 MB): xem-thu.sh tự dựng nếu chưa có.
FROM debian:bookworm-slim
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      libreoffice-impress \
      fonts-liberation2 fonts-dejavu-core \
      poppler-utils \
 && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 1000 lam
USER lam
WORKDIR /lam
