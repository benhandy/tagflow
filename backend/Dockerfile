FROM python:3.13-slim AS dependencies

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /build
COPY requirements.lock ./
RUN python -m pip install --no-cache-dir --prefix=/install --require-hashes -r requirements.lock

FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
RUN groupadd --system --gid 10001 tagflow \
    && useradd --system --uid 10001 --gid tagflow --home-dir /app tagflow

COPY --from=dependencies /install /usr/local
COPY --chown=tagflow:tagflow . .

USER 10001:10001
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
